// One-off copy of accounts and friendships from Turso into Firebase.
//   npx tsx scripts/migrate-turso-to-firebase.ts          (dry run)
//   npx tsx scripts/migrate-turso-to-firebase.ts --write
// Needs TURSO_* and FIREBASE_SERVICE_ACCOUNT. Past sends and notifications stay
// in Turso. Safe to run again: existing accounts and profiles are left alone.
import dotenv from "dotenv";
import { createClient } from "@libsql/client";

dotenv.config();

async function main() {
  const write = process.argv.includes("--write");
  const { auth, db } = await import("../src/firebase");
  const { SIGNUP_BONUS } = await import("../src/coins");
  const turso = createClient({
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN!,
  });

  const users = (await turso.execute("SELECT * FROM users")).rows;
  const friends = (await turso.execute("SELECT * FROM friends")).rows;
  console.log(`${users.length} users, ${friends.length} friendships`);
  if (!write) return console.log("Dry run. Pass --write to copy.");

  const uids = new Map<number, string>();
  for (const u of users) {
    const email = String(u.email).toLowerCase();
    let account = await auth.getUserByEmail(email).catch(() => null);
    if (!account) {
      const password = String(u.password);
      account = await auth
        .createUser({
          email,
          displayName: String(u.name),
          // Firebase needs 6+ characters; shorter ones must use "forgot password".
          ...(password.length >= 6 ? { password } : {}),
        })
        .catch((err) => {
          console.error(`Skipped ${email}: ${err.message}`);
          return null;
        });
    }
    if (!account) continue;
    uids.set(Number(u.id), account.uid);
    await db
      .collection("users")
      .doc(account.uid)
      .create({ name: u.name, email, coins: SIGNUP_BONUS, createdAt: u.createdAt })
      .catch(() => {});
  }

  for (const f of friends) {
    const a = uids.get(Number(f.userId));
    const b = uids.get(Number(f.friendId));
    if (!a || !b || f.status === "blocked") continue;
    await db
      .collection("friendships")
      .doc([a, b].sort().join("_"))
      .set({ users: [a, b], requestedBy: a, status: f.status, createdAt: f.createdAt });
  }
  console.log("Done");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
