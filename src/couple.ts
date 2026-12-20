// Everything two partners do together: daily question, streak, chick and visits.
import express from "express";
import { db } from "./firebase";
import { today } from "./coins";
import { QUESTIONS } from "./questions";
import { authed, HttpError, notify, pairId, areFriends } from "./shared";

const router = express.Router();
const users = db.collection("users");
const couples = db.collection("couples");
const ledger = db.collection("coinTransactions");

export const DAY_REWARD = 5;
export const MOODS = ["😊", "🥰", "😴", "😢", "😤", "🤒"];
export const REACTIONS = ["thappad", "laat", "pyaar"];
export const SHOP = [
  { id: "bow", emoji: "🎀", name: "Bow", cost: 20 },
  { id: "cap", emoji: "🧢", name: "Cap", cost: 40 },
  { id: "glasses", emoji: "🕶️", name: "Shades", cost: 60 },
  { id: "crown", emoji: "👑", name: "Crown", cost: 100 },
];

const DAY_MS = 86_400_000;
const dayNumber = (day: string) => Math.floor(Date.parse(day) / DAY_MS);

// A streak survives until a whole day is missed.
const liveStreak = (couple: FirebaseFirestore.DocumentData | undefined) =>
  couple?.lastComplete && dayNumber(today()) - dayNumber(couple.lastComplete) <= 1
    ? couple.streak
    : 0;

const questionFor = (coupleId: string, day: string) => {
  const offset = [...coupleId].reduce((sum, c) => sum + c.charCodeAt(0), 0);
  return QUESTIONS[(dayNumber(day) + offset) % QUESTIONS.length];
};

// Both people must be friends and have chosen each other.
const pair = async (uid: string) => {
  const me = (await users.doc(uid).get()).data();
  if (!me?.partnerId || !(await areFriends(uid, me.partnerId))) return null;
  const them = (await users.doc(me.partnerId).get()).data();
  if (!them) return null;
  return {
    me,
    them,
    partnerId: me.partnerId as string,
    id: pairId(uid, me.partnerId),
    mutual: them.partnerId === uid,
  };
};

const mutualPair = async (uid: string) => {
  const p = await pair(uid);
  if (!p?.mutual) throw new HttpError(409, "Pair with your partner first");
  return p;
};

const view = async (uid: string) => {
  const p = await pair(uid);
  if (!p) return { status: "none" };
  if (!p.mutual) return { status: "waiting", partnerName: p.them.name };

  const day = today();
  const ref = couples.doc(p.id);
  const [couple, entry] = await db.getAll(ref, ref.collection("days").doc(day));
  const answers = entry.data()?.answers || {};
  const reactions = entry.data()?.reactions || {};
  const mine = answers[uid] || null;
  const theirs = answers[p.partnerId] || null;
  const c = couple.data();

  return {
    status: "paired",
    day,
    partner: {
      id: p.partnerId,
      name: p.them.name,
      mood: p.them.moodDay === day ? p.them.mood : null,
      timezone: p.them.timezone || null,
    },
    myMood: p.me.moodDay === day ? p.me.mood : null,
    question: questionFor(p.id, day),
    myAnswer: mine,
    partnerAnswered: !!theirs,
    // Hidden until you have answered too.
    partnerAnswer: mine ? theirs : null,
    myReaction: reactions[uid] || null,
    partnerReaction: reactions[p.partnerId] || null,
    streak: liveStreak(c),
    growth: c?.growth || 0,
    nextVisit: c?.nextVisit && c.nextVisit >= day ? c.nextVisit : null,
    owned: c?.owned || [],
    wearing: c?.wearing || null,
    shop: SHOP,
  };
};

// Sends the partner's widget the latest mood and visit date.
const pushStatus = async (uid: string, title: string, body: string) => {
  const p = await pair(uid);
  if (!p?.mutual) return;
  const couple = (await couples.doc(p.id).get()).data();
  await notify(p.partnerId, title, body, {
    widgetStatus: {
      to: p.partnerId,
      mood: p.me.moodDay === today() ? p.me.mood : "",
      visit: couple?.nextVisit || "",
    },
  });
};

router.get("/couple", authed(async (_req, _res, uid) => view(uid)));

router.post(
  "/couple/answer",
  authed(async (req, _res, uid) => {
    const text = String(req.body.text || "").trim();
    if (!text || text.length > 300) throw new HttpError(400, "Write 1 to 300 characters");
    const p = await mutualPair(uid);
    const day = today();
    const coupleRef = couples.doc(p.id);
    const dayRef = coupleRef.collection("days").doc(day);

    const completed = await db.runTransaction(async (tx) => {
      const [couple, entry, me, them] = await tx.getAll(
        coupleRef,
        dayRef,
        users.doc(uid),
        users.doc(p.partnerId)
      );
      const answers = entry.data()?.answers || {};
      if (answers[uid]) throw new HttpError(409, "You already answered today");
      tx.set(dayRef, { answers: { [uid]: { text, at: Date.now() } } }, { merge: true });
      if (!answers[p.partnerId]) return false;

      // Second answer of the day: grow the chick and pay both.
      const c = couple.data();
      tx.set(
        coupleRef,
        {
          users: [uid, p.partnerId],
          streak: liveStreak(c) + 1,
          lastComplete: day,
          growth: (c?.growth || 0) + 1,
        },
        { merge: true }
      );
      for (const person of [me, them]) {
        const coins = person.data()!.coins + DAY_REWARD;
        tx.update(person.ref, { coins });
        tx.create(ledger.doc(), {
          userId: person.id,
          amount: DAY_REWARD,
          balance: coins,
          reason: "daily-question",
          createdAt: new Date().toISOString(),
        });
      }
      return true;
    });

    await notify(
      p.partnerId,
      completed ? "Today's answers are in" : `${p.me.name} answered`,
      completed ? `See what ${p.me.name} said` : "Answer today's question to see it"
    );
    return view(uid);
  })
);

router.post(
  "/couple/react",
  authed(async (req, _res, uid) => {
    const reaction = String(req.body.reaction || "");
    if (!REACTIONS.includes(reaction)) throw new HttpError(400, "Unknown reaction");
    const p = await mutualPair(uid);
    const ref = couples.doc(p.id).collection("days").doc(today());
    const data = (await ref.get()).data();
    if (!data?.answers?.[uid] || !data.answers[p.partnerId]) {
      throw new HttpError(409, "React once you have both answered");
    }
    if (data.reactions?.[uid] !== reaction) {
      await ref.set({ reactions: { [uid]: reaction } }, { merge: true });
      await notify(p.partnerId, `${p.me.name} reacted`, `${reaction} on your answer`);
    }
    return view(uid);
  })
);

router.put(
  "/couple/visit",
  authed(async (req, _res, uid) => {
    const date = req.body.date ? String(req.body.date) : null;
    if (date) {
      const ahead = dayNumber(date) - dayNumber(today());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(ahead >= 0 && ahead <= 730)) {
        throw new HttpError(400, "Pick a date within the next two years");
      }
    }
    const p = await mutualPair(uid);
    await couples.doc(p.id).set({ users: [uid, p.partnerId], nextVisit: date }, { merge: true });
    await pushStatus(uid, "Next visit", date ? `${p.me.name} set a date` : `${p.me.name} cleared the date`);
    return view(uid);
  })
);

// Mood lasts for today. Timezone lets the partner see your local time.
router.put(
  "/couple/me",
  authed(async (req, _res, uid) => {
    const { mood, timezone } = req.body;
    const update: Record<string, string> = {};
    if (mood !== undefined) {
      if (!MOODS.includes(mood)) throw new HttpError(400, "Unknown mood");
      update.mood = mood;
      update.moodDay = today();
    }
    if (typeof timezone === "string" && timezone.length < 60) update.timezone = timezone;
    if (!Object.keys(update).length) throw new HttpError(400, "Nothing to update");
    const before = (await users.doc(uid).get()).data();
    await users.doc(uid).update(update);
    if (mood && (before?.mood !== mood || before?.moodDay !== today())) {
      await pushStatus(uid, "Mood update", `${before?.name} is feeling ${mood}`);
    }
    return view(uid);
  })
);

// Buys an item for the shared chick (once), and puts it on.
router.post(
  "/couple/shop",
  authed(async (req, _res, uid) => {
    const item = SHOP.find((i) => i.id === req.body.itemId);
    if (!item) throw new HttpError(400, "Unknown item");
    const p = await mutualPair(uid);
    const ref = couples.doc(p.id);
    await db.runTransaction(async (tx) => {
      const [couple, me] = await tx.getAll(ref, users.doc(uid));
      const owned: string[] = couple.data()?.owned || [];
      if (!owned.includes(item.id)) {
        const coins = me.data()!.coins - item.cost;
        if (coins < 0) throw new HttpError(402, `You need ${item.cost} Boo Coins`);
        tx.update(me.ref, { coins });
        tx.create(ledger.doc(), {
          userId: uid,
          amount: -item.cost,
          balance: coins,
          reason: "shop",
          createdAt: new Date().toISOString(),
        });
      }
      tx.set(
        ref,
        { users: [uid, p.partnerId], owned: [...new Set([...owned, item.id])], wearing: item.id },
        { merge: true }
      );
    });
    return view(uid);
  })
);

export default router;
