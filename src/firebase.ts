import { existsSync, readFileSync } from "fs";
import { initializeApp, getApps, cert, applicationDefault } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

export const usingEmulator = !!process.env.FIRESTORE_EMULATOR_HOST;

if (!getApps().length) {
  // Local development can use the downloaded key file instead of the env var.
  const json =
    process.env.FIREBASE_SERVICE_ACCOUNT ||
    (!usingEmulator && existsSync("serviceAccountKey.json")
      ? readFileSync("serviceAccountKey.json", "utf8")
      : undefined);
  const account = json ? JSON.parse(json) : undefined;
  const projectId = account?.project_id || process.env.FIREBASE_PROJECT_ID || "boop";
  initializeApp(
    usingEmulator
      ? { projectId: process.env.FIREBASE_PROJECT_ID || "boop" }
      : {
          projectId,
          credential: account ? cert(account) : applicationDefault(),
        }
  );
}

export const auth = getAuth();
export const db = getFirestore();
