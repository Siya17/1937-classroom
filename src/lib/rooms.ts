import { randomUUID } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import type { DocumentSnapshot, Transaction } from "firebase-admin/firestore";
import { database } from "./db";
import { effectivePhase, upgradeState, type State } from "./classroom";

export type Seat = {
  id: string;
  tokenHash: string;
  expiresAt: number;
  nickname: string | null;
  practiceDone: boolean;
  assignment: number;
  replacementHash: string | null;
  replacementUntil: number | null;
};

export type Team = {
  country: string;
  name: string;
  codeHash: string;
  capacity: number;
  leaderSessionId: string | null;
  sessions: Seat[];
};

export type Game = {
  id: string;
  teacherId: string;
  createdAt: number;
  title: string;
  version: number;
  teams: Team[];
  state: State;
};

export const roomRef = (room: string) =>
  database().collection("rooms").doc(room);
const signal = (id: string) => database().collection("roomVersions").doc(id);

// State includes pairs of allied countries (nested arrays) and the entire
// event log. Compact JSON bytes keep those structures intact in Firestore.
function encode(game: Game) {
  const { phase, deadline, round, totalRounds } = game.state;
  const state = deflateRawSync(JSON.stringify(game.state));
  return { ...game, state, clock: { phase, deadline, round, totalRounds } };
}

export function readGame(snapshot: DocumentSnapshot): Game {
  const data = snapshot.data();
  if (!data) throw new Error("Room not found / ルームが見つかりません");
  const state = upgradeState(JSON.parse(inflateRawSync(data.state).toString()));
  return {
    id: data.id,
    title: data.title,
    teacherId: data.teacherId,
    createdAt: data.createdAt,
    version: data.version,
    teams: data.teams,
    state,
  };
}

export async function createGame(
  room: string,
  teacherId: string,
  title: string,
  state: State,
) {
  const game: Game = {
    id: randomUUID(),
    title,
    teacherId,
    createdAt: Date.now(),
    version: 0,
    teams: [],
    state,
  };
  const batch = database().batch();
  batch.create(roomRef(room), encode(game));
  batch.create(signal(game.id), { version: 0 });
  await batch.commit();
}

export async function listGames(teacherId: string) {
  const games = await database()
    .collection("rooms")
    .where("teacherId", "==", teacherId)
    .select("title", "createdAt", "clock")
    .get();
  return games.docs
    .sort((a, b) => b.get("createdAt") - a.get("createdAt"))
    .map((doc) => ({
      room: doc.id,
      title: doc.get("title"),
      phase: effectivePhase(doc.get("clock"), Date.now()),
    }));
}

export function saveGame(tx: Transaction, room: string, game: Game) {
  game.version++;
  tx.set(roomRef(room), encode(game));
  tx.set(signal(game.id), { version: game.version });
}

export async function deleteGame(tx: Transaction, room: string, game: Game) {
  const ref = roomRef(room);
  const receipts = await tx.get(ref.collection("commands").select());
  for (const receipt of receipts.docs) tx.delete(receipt.ref);
  tx.delete(signal(game.id));
  tx.delete(ref);
}

export function moveSeat(student: Seat, source: Team, target: Team) {
  source.sessions = source.sessions.filter((s) => s.id !== student.id);
  student.assignment++;
  student.practiceDone = false;
  student.replacementHash = null;
  student.replacementUntil = null;
  target.sessions.push(student);
}
