import express, { Request } from "express";
import { FieldValue } from "firebase-admin/firestore";
import { auth, db } from "./firebase";
import {
  DAILY_REWARD,
  MESSAGE_COST,
  MESSAGE_TYPES,
  SIGNUP_BONUS,
  today,
} from "./coins";
import moves from "./moves.json";
import { authed, HttpError, send, notify, pairId, areFriends } from "./shared";

const router = express.Router();
const users = db.collection("users");
const friendships = db.collection("friendships");
const thappads = db.collection("thappads");
const notifications = db.collection("notifications");
const ledger = db.collection("coinTransactions");

const own = (req: Request, uid: string) => {
  if (req.params.userId !== uid) throw new HttpError(403, "Not allowed");
};

const now = () => new Date().toISOString();

const publicUser = (id: string, u: FirebaseFirestore.DocumentData) => ({
  id,
  name: u.name,
  email: u.email,
  createdAt: u.createdAt,
});

const profile = (id: string, u: FirebaseFirestore.DocumentData) => ({
  ...publicUser(id, u),
  coins: u.coins,
  sentCount: u.sentCount || 0,
  receivedCount: u.receivedCount || 0,
  canClaimDaily: u.lastDaily !== today(),
});

// Creates the profile and pays the signup bonus, exactly once per account.
const ensureProfile = (uid: string, name: string, email: string) =>
  db.runTransaction(async (tx) => {
    const ref = users.doc(uid);
    const snap = await tx.get(ref);
    if (snap.exists) return profile(uid, snap.data()!);
    const user = { name, email, coins: SIGNUP_BONUS, createdAt: now() };
    tx.create(ref, user);
    tx.create(ledger.doc(), {
      userId: uid,
      amount: SIGNUP_BONUS,
      balance: SIGNUP_BONUS,
      reason: "signup",
      createdAt: now(),
    });
    return profile(uid, user);
  });

const NOTE_MAX = 120;

// The chosen partner, and the latest note from them for the widget.
const partnerInfo = async (uid: string) => {
  const me = (await users.doc(uid).get()).data()!;
  const none = { partner: null, widgetNote: null };
  if (!me.partnerId || !(await areFriends(uid, me.partnerId))) return none;
  const them = (await users.doc(me.partnerId).get()).data();
  if (!them) return none;
  return {
    partner: { id: me.partnerId, name: them.name, mutual: them.partnerId === uid },
    widgetNote: me.widgetNote?.fromId === me.partnerId ? me.widgetNote : null,
  };
};

router.put(
  "/partner",
  authed(async (req, _res, uid) => {
    const partnerId = String(req.body.partnerId || "");
    if (!partnerId || partnerId === uid || !(await areFriends(uid, partnerId))) {
      throw new HttpError(403, "Your partner must be one of your friends");
    }
    await users.doc(uid).update({ partnerId });
  })
);

router.post(
  "/note",
  authed(async (req, _res, uid) => {
    const text = String(req.body.text || "").trim();
    if (!text || text.length > NOTE_MAX) {
      throw new HttpError(400, `Write 1 to ${NOTE_MAX} characters`);
    }
    const note = await db.runTransaction(async (tx) => {
      const me = (await tx.get(users.doc(uid))).data();
      if (!me?.partnerId) throw new HttpError(409, "Choose your partner first");
      const [partner, friendship] = await tx.getAll(
        users.doc(me.partnerId),
        friendships.doc(pairId(uid, me.partnerId))
      );
      // Both sides must agree before anything appears on a home screen.
      if (friendship.data()?.status !== "accepted" || partner.data()?.partnerId !== uid) {
        throw new HttpError(409, "Your partner hasn't chosen you yet");
      }
      const last = partner.data()!.widgetNote;
      if (last?.fromId === uid && Date.now() - last.at < 2000) {
        throw new HttpError(429, "Give it a second before sending another");
      }
      const next = { fromId: uid, fromName: me.name, text, at: Date.now() };
      tx.update(partner.ref, { widgetNote: next });
      return { ...next, to: partner.id };
    });
    await notify(note.to, `${note.fromName} left you a note`, note.text, {
      widgetNote: { to: note.to, from: note.fromName, text: note.text, at: note.at },
    });
    return { at: note.at };
  })
);

router.post("/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name?.trim() || !email || !password || password.length < 6) {
    return res.status(400).json({
      success: false,
      message: "Enter a name, email and a password of at least 6 characters",
    });
  }
  try {
    const account = await auth.createUser({ email, password, displayName: name.trim() });
    const data = await ensureProfile(account.uid, name.trim(), account.email!);
    res.status(201).json({ success: true, data });
  } catch (err: any) {
    if (err?.code === "auth/email-already-exists") {
      return res.status(409).json({ success: false, message: "User with this email already exists" });
    }
    send(res, err);
  }
});

router.get(
  "/me",
  authed(async (_req, _res, uid) => {
    const account = await auth.getUser(uid);
    const email = account.email || "";
    const me = await ensureProfile(uid, account.displayName || email.split("@")[0], email);
    return { ...me, ...(await partnerInfo(uid)) };
  })
);

router.post(
  "/coins/daily",
  authed((_req, _res, uid) =>
    db.runTransaction(async (tx) => {
      const ref = users.doc(uid);
      const user = (await tx.get(ref)).data();
      if (!user) throw new HttpError(404, "Profile not found");
      if (user.lastDaily === today()) {
        throw new HttpError(409, "You already claimed today's Boo Coins");
      }
      const coins = user.coins + DAILY_REWARD;
      tx.update(ref, { coins, lastDaily: today() });
      tx.create(ledger.doc(), {
        userId: uid,
        amount: DAILY_REWARD,
        balance: coins,
        reason: "daily",
        createdAt: now(),
      });
      return { coins, reward: DAILY_REWARD };
    })
  )
);

router.post(
  "/send-thappad",
  authed(async (req, _res, uid) => {
    const { receiverId, moveId, type, message, requestId } = req.body;
    if (!receiverId || !/^[A-Za-z0-9-]{8,64}$/.test(requestId || "")) {
      throw new HttpError(400, "Missing receiverId or requestId");
    }
    if (receiverId === uid) throw new HttpError(400, "You cannot send to yourself");

    // Either a move from the catalog, or a custom message of a given type.
    let item: { category: string; title: string; body: string; cost: number; image: string | null };
    if (moveId) {
      const move = moves.find((m) => m.id === moveId);
      if (!move) throw new HttpError(400, "Unknown move");
      item = { ...move, body: move.description };
    } else {
      if (!MESSAGE_TYPES.includes(type)) throw new HttpError(400, "Unknown message type");
      const title = `${type.charAt(0).toUpperCase()}${type.slice(1)} Thappad`;
      const body = String(message || "").trim().slice(0, 200);
      item = { category: type, title, body: body || `You received a ${type} thappad!`, cost: MESSAGE_COST, image: null };
    }

    const thappadRef = thappads.doc(`${uid}_${requestId}`);
    const result = await db.runTransaction(async (tx) => {
      const [sender, receiver, friendship, existing] = await tx.getAll(
        users.doc(uid),
        users.doc(String(receiverId)),
        friendships.doc(pairId(uid, String(receiverId))),
        thappadRef
      );
      if (!sender.exists) throw new HttpError(404, "Profile not found");
      const balance: number = sender.data()!.coins;
      // A retry of a send that already went through: charge nothing.
      if (existing.exists) return { coins: balance, cost: existing.data()!.cost, repeat: true };
      if (!receiver.exists) throw new HttpError(404, "Receiver not found");
      if (friendship.data()?.status !== "accepted") {
        throw new HttpError(403, "You can only send thappads to your friends");
      }
      if (balance < item.cost) {
        throw new HttpError(402, `Not enough Boo Coins. You need ${item.cost} and have ${balance}.`);
      }
      const coins = balance - item.cost;
      const createdAt = now();
      const senderName = sender.data()!.name;

      tx.update(sender.ref, { coins, sentCount: FieldValue.increment(1) });
      tx.update(receiver.ref, { receivedCount: FieldValue.increment(1) });
      tx.create(thappadRef, {
        senderId: uid,
        receiverId: receiver.id,
        participants: [uid, receiver.id],
        title: item.title,
        message: item.body,
        type: item.category,
        cost: item.cost,
        status: "sent",
        createdAt,
      });
      tx.create(notifications.doc(), {
        userId: receiver.id,
        title: `${senderName} sent you: ${item.title}`,
        body: item.body,
        data: JSON.stringify({ senderId: uid, senderName, title: item.title, imageUrl: item.image }),
        type: "thappad",
        isRead: 0,
        createdAt,
      });
      if (item.cost > 0) {
        tx.create(ledger.doc(), {
          userId: uid,
          amount: -item.cost,
          balance: coins,
          reason: "send",
          thappadId: thappadRef.id,
          createdAt,
        });
      }
      return { coins, cost: item.cost, repeat: false };
    });

    if (!result.repeat) await notify(String(receiverId), item.title, item.body);
    return { coins: result.coins, cost: result.cost };
  })
);

const page = (req: Request) => Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
const list = (snap: FirebaseFirestore.QuerySnapshot) =>
  snap.docs.map((d) => ({ id: d.id, ...d.data() }));

router.get(
  "/thappads/:userId",
  authed(async (req, _res, uid) => {
    own(req, uid);
    const query =
      req.query.type === "sent"
        ? thappads.where("senderId", "==", uid)
        : req.query.type === "received"
        ? thappads.where("receiverId", "==", uid)
        : thappads.where("participants", "array-contains", uid);
    return list(await query.orderBy("createdAt", "desc").limit(page(req)).get());
  })
);

router.get(
  "/notifications/:userId",
  authed(async (req, _res, uid) => {
    own(req, uid);
    let query: FirebaseFirestore.Query = notifications.where("userId", "==", uid);
    if (req.query.unreadOnly === "true") query = query.where("isRead", "==", 0);
    return list(await query.orderBy("createdAt", "desc").limit(page(req)).get());
  })
);

const ownNotification = async (id: string, uid: string) => {
  const snap = await notifications.doc(id).get();
  if (snap.data()?.userId !== uid) throw new HttpError(404, "Notification not found");
  return snap.ref;
};

router.put(
  "/notifications/:id/read",
  authed(async (req, _res, uid) => {
    await (await ownNotification(req.params.id, uid)).update({ isRead: 1 });
  })
);

router.delete(
  "/notifications/:id",
  authed(async (req, _res, uid) => {
    await (await ownNotification(req.params.id, uid)).delete();
  })
);

router.get(
  "/users",
  authed(async (req, _res, uid) => {
    const term = String(req.query.search || "").toLowerCase();
    const snap = await users.limit(200).get();
    return snap.docs
      .filter((d) => d.id !== uid)
      .map((d) => publicUser(d.id, d.data()))
      .filter((u) => !term || u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term))
      .slice(0, 50);
  })
);

router.post(
  "/friends/request",
  authed(async (req, _res, uid) => {
    const friendId = String(req.body.friendId || "");
    if (!friendId || friendId === uid) throw new HttpError(400, "Choose someone else to add");
    const name = await db.runTransaction(async (tx) => {
      const [me, friend, existing] = await tx.getAll(
        users.doc(uid),
        users.doc(friendId),
        friendships.doc(pairId(uid, friendId))
      );
      if (!me.exists || !friend.exists) throw new HttpError(404, "User not found");
      if (existing.exists) throw new HttpError(409, "Friend request already exists");
      const myName = me.data()!.name;
      tx.create(existing.ref, {
        users: [uid, friendId],
        requestedBy: uid,
        status: "pending",
        createdAt: now(),
      });
      tx.create(notifications.doc(), {
        userId: friendId,
        title: "Friend Request",
        body: `${myName} sent you a friend request`,
        data: JSON.stringify({ senderId: uid, senderName: myName }),
        type: "system",
        isRead: 0,
        createdAt: now(),
      });
      return myName;
    });
    await notify(friendId, "Friend Request", `${name} sent you a friend request`);
  })
);

router.post(
  "/friends/accept",
  authed(async (req, _res, uid) => {
    const ref = friendships.doc(String(req.body.requestId || "-"));
    const requester = await db.runTransaction(async (tx) => {
      const data = (await tx.get(ref)).data();
      // Only the person who received the request can accept it.
      if (!data || !data.users.includes(uid) || data.requestedBy === uid) {
        throw new HttpError(404, "Friend request not found");
      }
      if (data.status !== "pending") throw new HttpError(400, "Friend request is not pending");
      tx.update(ref, { status: "accepted" });
      return data.requestedBy as string;
    });
    await notify(requester, "Friend Request Accepted", "Your friend request has been accepted");
  })
);

const otherUsers = async (ids: string[]) => {
  if (!ids.length) return [];
  const snaps = await db.getAll(...ids.map((id) => users.doc(id)));
  return snaps.filter((s) => s.exists).map((s) => publicUser(s.id, s.data()!));
};

const myFriendships = (uid: string) => friendships.where("users", "array-contains", uid).get();

router.get(
  "/friends/:userId",
  authed(async (req, _res, uid) => {
    own(req, uid);
    const ids = (await myFriendships(uid)).docs
      .filter((d) => d.data().status === "accepted")
      .map((d) => d.data().users.find((id: string) => id !== uid));
    return otherUsers(ids);
  })
);

router.get(
  "/friends/requests/:userId",
  authed(async (req, _res, uid) => {
    own(req, uid);
    const docs = (await myFriendships(uid)).docs.filter(
      (d) => d.data().status === "pending" && d.data().requestedBy !== uid
    );
    const requesters = await otherUsers(docs.map((d) => d.data().requestedBy));
    return docs.map((d) => ({
      requestId: d.id,
      requester: requesters.find((u) => u.id === d.data().requestedBy),
      createdAt: d.data().createdAt,
    }));
  })
);

router.delete(
  "/friends/:userId/:friendId",
  authed(async (req, _res, uid) => {
    own(req, uid);
    await friendships.doc(pairId(uid, req.params.friendId)).delete();
  })
);

export default router;
