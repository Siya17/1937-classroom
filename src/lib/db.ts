import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import type { Transaction } from "firebase-admin/firestore";

function firebaseApp() {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Missing Firebase project ID");
  const demo = projectId.startsWith("demo-");
  if (
    demo !== !!process.env.FIRESTORE_EMULATOR_HOST ||
    demo !== !!process.env.FIREBASE_AUTH_EMULATOR_HOST
  )
    throw new Error("Use both Firebase emulators with a demo project only");
  const existing = getApps().find((app) => app.name === "classroom");
  if (existing) return existing;
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  return initializeApp(
    {
      projectId,
      ...(serviceAccount && !demo
        ? { credential: cert(JSON.parse(serviceAccount)) }
        : {}),
    },
    "classroom",
  );
}

export const database = () => getFirestore(firebaseApp());
export const teacherAuth = () => getAuth(firebaseApp());

// Stagger simultaneous submissions to the same document on this server to
// avoid a burst of transaction retries. Firestore arbitrates across servers.
const pending = new Map<string, Promise<void>>();
export async function transact<T>(
  key: string,
  work: (tx: Transaction) => Promise<T>,
) {
  const previous = pending.get(key) ?? Promise.resolve();
  const result = previous.then(() =>
    database().runTransaction(work, { maxAttempts: 10 }),
  );
  const done = result.then(
    () => {},
    () => {},
  );
  pending.set(key, done);
  try {
    return await result;
  } finally {
    if (pending.get(key) === done) pending.delete(key);
  }
}

/** Reuse a single counter document across windows for each hashed key. */
export async function rateLimited(key: string, limit: number, seconds = 60) {
  const ref = database().collection("rateLimits").doc(key);
  return transact(ref.path, async (tx) => {
    const last = (await tx.get(ref)).data();
    const window = Math.floor(Date.now() / (seconds * 1000));
    const count = last?.window === window ? last.count : 0;
    if (count >= limit) return true;
    tx.set(ref, { window, count: count + 1 });
    return false;
  });
}
