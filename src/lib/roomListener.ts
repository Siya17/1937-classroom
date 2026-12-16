import { getApps, initializeApp } from "firebase/app";
import {
  connectFirestoreEmulator,
  doc,
  getFirestore,
  onSnapshot,
} from "firebase/firestore";

function client() {
  const existing = getApps().find((app) => app.name === "room-notifications");
  if (existing) return getFirestore(existing);
  const app = initializeApp(
    {
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    },
    "room-notifications",
  );
  const db = getFirestore(app);
  const emulator = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR_HOST;
  if (emulator) {
    const [host, port] = emulator.split(":");
    connectFirestoreEmulator(db, host, Number(port));
  }
  return db;
}

/** A listener carries only the version. A missing signal triggers an API recheck. */
export function watchRoom(
  id: string,
  notify: (version: number | null) => void,
) {
  return onSnapshot(
    doc(client(), "roomVersions", id),
    { includeMetadataChanges: true },
    (snapshot) =>
      notify(
        snapshot.metadata.fromCache ? null : (snapshot.data()?.version ?? null),
      ),
    () => notify(null),
  );
}
