// Runs against the Firebase emulators: npm test
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import app from "../index";
import moves from "../src/moves.json";

let server: Server;
let base = "";
before(() => {
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
after(() => void server.close());

const call = async (method: string, path: string, token?: string, body?: object) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, ...((await res.json()) as any) };
};

const signUp = async (name: string) => {
  const email = `${name}-${randomUUID()}@test.dev`;
  const password = "password123";
  const created = await call("POST", "/register", undefined, { name, email, password });
  assert.equal(created.status, 201);
  const res = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) }
  );
  const { idToken } = (await res.json()) as { idToken: string };
  return { id: created.data.id as string, token: idToken, coins: created.data.coins };
};

test("Boo Coins", async () => {
  const [a, b, c] = [await signUp("asha"), await signUp("bilal"), await signUp("cy")];
  const coins = async (t: string) => {
    const r = await call("GET", "/me", t);
    assert.equal(r.status, 200, r.message);
    return r.data.coins;
  };
  const sendMove = (token: string, receiverId: string, moveId: string, requestId: string = randomUUID(), extra = {}) =>
    call("POST", "/send-thappad", token, { receiverId, moveId, requestId, ...extra });
  const cheap = moves.find((m) => m.cost === 5)!;
  const pricey = moves.find((m) => m.cost === 500)!;
  const free = moves.find((m) => m.cost === 0)!;

  assert.equal(a.coins, 100, "signup bonus");
  assert.equal(await coins(a.token), 100, "bonus is paid once");
  assert.equal((await call("GET", "/me")).status, 401);
  assert.equal((await sendMove(a.token, b.id, cheap.id)).status, 403, "friends only");

  assert.equal((await call("POST", "/friends/request", a.token, { friendId: b.id })).status, 200);
  const [request] = (await call("GET", `/friends/requests/${b.id}`, b.token)).data;
  assert.equal(request.requester.id, a.id);
  assert.equal((await call("POST", "/friends/accept", a.token, request)).status, 404, "sender cannot accept");
  assert.equal((await call("POST", "/friends/accept", c.token, request)).status, 404, "stranger cannot accept");
  assert.equal((await call("POST", "/friends/accept", b.token, request)).status, 200);
  assert.equal((await call("GET", `/friends/${a.id}`, a.token)).data[0].id, b.id);

  // A retry with the same requestId charges once. A price sent by the client is ignored.
  const requestId = randomUUID();
  assert.equal((await sendMove(a.token, b.id, cheap.id, requestId, { cost: 0 })).data.coins, 95);
  assert.equal((await sendMove(a.token, b.id, cheap.id, requestId)).data.coins, 95);
  assert.equal((await sendMove(a.token, b.id, pricey.id)).status, 402);
  assert.equal((await sendMove(a.token, b.id, free.id)).data.coins, 95);
  const message = { receiverId: b.id, type: "love", message: "hi", requestId: randomUUID() };
  assert.equal((await call("POST", "/send-thappad", a.token, message)).data.coins, 93);

  // Parallel sends can never take the balance below zero: 93 coins buy 18 five-coin moves.
  const burst = await Promise.all(Array.from({ length: 22 }, () => sendMove(a.token, b.id, cheap.id)));
  const ok = burst.filter((r) => r.status === 200).length;
  assert.ok(ok <= 18, `${ok} sends succeeded`);
  assert.equal(await coins(a.token), 93 - ok * 5);
  assert.equal(await coins(b.token), 100, "receiving costs nothing");

  const before = await coins(a.token);
  const claims = await Promise.all([1, 2, 3].map(() => call("POST", "/coins/daily", a.token)));
  assert.equal(claims.filter((r) => r.status === 200).length, 1, "one daily reward");
  assert.equal(await coins(a.token), before + 10);

  // Nobody can read or change someone else's data.
  assert.equal((await call("GET", `/notifications/${b.id}`, c.token)).status, 403);
  assert.equal((await call("GET", `/thappads/${b.id}`, c.token)).status, 403);
  const inbox = (await call("GET", `/notifications/${b.id}`, b.token)).data;
  assert.equal((await call("PUT", `/notifications/${inbox[0].id}/read`, c.token)).status, 404);
  assert.equal((await call("PUT", `/notifications/${inbox[0].id}/read`, b.token)).status, 200);
  assert.equal((await call("DELETE", `/notifications/${inbox[0].id}`, b.token)).status, 200);
  assert.ok((await call("GET", `/thappads/${a.id}?type=sent`, a.token)).data.length > 0);

  // Partner notes need both people to choose each other.
  const note = (token: string, text: string) => call("POST", "/note", token, { text });
  const partner = (token: string, partnerId: string) => call("PUT", "/partner", token, { partnerId });
  assert.equal((await note(a.token, "hi")).status, 409, "no partner");
  assert.equal((await partner(a.token, c.id)).status, 403, "friends only");
  assert.equal((await partner(a.token, b.id)).status, 200);
  assert.equal((await note(a.token, "hi")).status, 409, "not mutual");
  assert.equal((await partner(b.token, a.id)).status, 200);
  assert.equal((await note(a.token, "x".repeat(121))).status, 400);
  assert.equal((await note(a.token, "miss you")).status, 200);
  assert.equal((await note(a.token, "again")).status, 429);
  const me = (await call("GET", "/me", b.token)).data;
  assert.equal(me.widgetNote.text, "miss you");
  assert.equal(me.partner.mutual, true);

  // Couple: the partner's answer stays hidden until you answer.
  const couple = async (t: string) => (await call("GET", "/couple", t)).data;
  const answer = (t: string, text: string) => call("POST", "/couple/answer", t, { text });
  assert.equal((await couple(c.token)).status, "none");
  assert.equal((await couple(a.token)).status, "paired");
  const [coinsA, coinsB] = [await coins(a.token), await coins(b.token)];
  assert.equal((await answer(a.token, "your laugh")).status, 200);
  let seen = await couple(b.token);
  assert.equal(seen.partnerAnswered, true);
  assert.equal(seen.partnerAnswer, null);
  assert.equal(seen.question, (await couple(a.token)).question);
  assert.equal((await answer(a.token, "again")).status, 409);
  assert.equal((await call("POST", "/couple/react", b.token, { reaction: "pyaar" })).status, 409);
  seen = (await answer(b.token, "your voice")).data;
  assert.equal(seen.partnerAnswer.text, "your laugh");
  assert.equal(seen.streak, 1);
  assert.equal(seen.growth, 1);
  assert.equal(await coins(a.token), coinsA + 5, "both are paid");
  assert.equal(await coins(b.token), coinsB + 5);
  assert.equal((await call("POST", "/couple/react", b.token, { reaction: "pyaar" })).status, 200);
  assert.equal((await couple(a.token)).partnerReaction, "pyaar");

  const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
  assert.equal((await call("PUT", "/couple/visit", a.token, { date: "2001-01-01" })).status, 400);
  assert.equal((await call("PUT", "/couple/visit", a.token, { date: soon })).status, 200);
  assert.equal((await call("PUT", "/couple/me", a.token, { mood: "🥰", timezone: "Asia/Kolkata" })).status, 200);
  seen = await couple(b.token);
  assert.equal(seen.nextVisit, soon);
  assert.equal(seen.partner.mood, "🥰");

  // The shop refuses what you cannot afford, and charges once however often you press.
  assert.ok((await coins(a.token)) < 20);
  assert.equal((await call("POST", "/couple/shop", a.token, { itemId: "bow" })).status, 402);
  const before2 = await coins(b.token);
  const buys = await Promise.all([1, 2, 3].map(() => call("POST", "/couple/shop", b.token, { itemId: "bow" })));
  assert.ok(buys.some((r) => r.status === 200));
  assert.equal(await coins(b.token), before2 - 20);
  assert.equal((await couple(a.token)).wearing, "bow");
  assert.equal((await call("POST", "/couple/shop", b.token, { itemId: "nope" })).status, 400);

  assert.equal((await call("DELETE", `/friends/${a.id}/${b.id}`, a.token)).status, 200);
  assert.equal((await call("GET", "/me", b.token)).data.widgetNote, null, "gone with the friendship");
  assert.equal((await note(a.token, "hello?")).status, 409);
  assert.equal((await couple(a.token)).status, "none");
  assert.equal((await answer(a.token, "hi")).status, 409);
  assert.equal((await sendMove(a.token, b.id, free.id)).status, 403);
});
