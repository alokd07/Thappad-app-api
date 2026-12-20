import { initializeApp, getApps, cert, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

export const usingEmulator = !!process.env.FIRESTORE_EMULATOR_HOST;

if (!getApps().length) {
  const json = process.env.FIREBASE_SERVICE_ACCOUNT;
  const projectId = process.env.FIREBASE_PROJECT_ID || "boop";
  initializeApp(
    usingEmulator
      ? { projectId }
      : {
          projectId,
          credential: json ? cert(JSON.parse(json)) : applicationDefault(),
        }
  );
}

export const auth = getAuth();
export const db = getFirestore();
