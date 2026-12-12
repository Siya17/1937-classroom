import type { State, Command } from "./classroom";
export type RoomView = {
  gameId: string;
  room: string;
  title: string;
  state: State;
  /** Bumped by every change a viewer could see: state saves, joins, removals. */
  version: number;
  teacher: boolean;
  country: string | null;
  deviceId?: string;
  devices?: { country: string; id: string; leader: boolean }[];
  serverNow: number;
  teams: { country: string; name: string }[];
  /**
   * Present when `state.events` and `state.summaries` hold only what the
   * client was missing. The numbers are the full lengths, used to verify a
   * merge (see `mergeReply`).
   */
  delta?: { events: number; summaries: number };
};
export type Send = (command: Command, retryId?: string) => Promise<void>;
