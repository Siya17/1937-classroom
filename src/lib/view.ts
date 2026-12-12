import { redactFor } from "./classroom";
import type { State, Command } from "./classroom";
export type RoomView = {
  gameId: string;
  room: string;
  title: string;
  state: State;
  /** Bumped by every change a viewer could see: state saves, joins, removals. */
  version: number;
  teacher: boolean;
  projected?: boolean;
  studentCount?: number;
  country: string | null;
  deviceId?: string;
  assignment?: number;
  devices?: {
    nickname?: string | null;
    practiceDone?: boolean;
    assignment?: number;
    country: string;
    id: string;
    leader: boolean;
  }[];
  serverNow: number;
  teams: { capacity?: number; country: string; name: string }[];
  /**
   * Present when `state.events` and `state.summaries` hold only what the
   * client was missing. The numbers are the full lengths, used to verify a
   * merge (see `mergeReply`).
   */
  delta?: { events: number; summaries: number };
};
export type Send = (command: Command, retryId?: string) => Promise<void>;

// A projection has its own event cursor. Never merge it with a teacher's private log.
export function forProjector(view: RoomView): RoomView {
  if (!view.teacher || view.projected) return view;
  const state = redactFor(view.state, null, false);
  return {
    ...view,
    projected: true,
    studentCount: view.devices?.length ?? 0,
    devices: undefined,
    teams: view.teams.map(({ country }) => ({ country, name: country })),
    state: {
      ...state,
      events: state.events.filter(
        (e) => e.category !== "GM" && !e.command?.reason,
      ),
    },
  };
}
