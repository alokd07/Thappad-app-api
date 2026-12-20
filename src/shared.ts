// Helpers used by more than one router.
import { NextFunction, Request, Response } from "express";
import { auth, db, usingEmulator } from "./firebase";
import { sendNotificationToExternalId } from "./onesignalClient";

const friendships = db.collection("friendships");

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Handler = (req: Request, res: Response, uid: string) => Promise<unknown>;

export const send = (res: Response, err: unknown) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ success: false, message: err.message });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: "Something went wrong" });
};

// Every route below runs as the user in the Firebase ID token, never as an id
// taken from the request.
export const authed =
  (handler: Handler) => async (req: Request, res: Response, _next: NextFunction) => {
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    let uid: string;
    try {
      uid = (await auth.verifyIdToken(token || "")).uid;
    } catch {
      return res.status(401).json({ success: false, message: "Please log in again" });
    }
    try {
      const data = await handler(req, res, uid);
      res.json({ success: true, data });
    } catch (err) {
      send(res, err);
    }
  };

export const notify = async (uid: string, title: string, body: string, data?: object) => {
  if (usingEmulator) return; // never push to real devices from tests
  try {
    await sendNotificationToExternalId(`user_${uid}`, title, body, data ? { data, priority: 10 } as any : {});
  } catch (err) {
    // The action already succeeded; a failed push must not look like a failure.
    console.error("Push failed:", err);
  }
};

export const pairId = (a: string, b: string) => [a, b].sort().join("_");

export const areFriends = async (a: string, b: string) =>
  (await friendships.doc(pairId(a, b)).get()).data()?.status === "accepted";
