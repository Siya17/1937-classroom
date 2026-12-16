import type { RoomView } from "./view";

/**
 * Polling protocol. A phone polls every few seconds, but the game changes far
 * less often, and the event log only ever grows. So a poll carries a cursor
 * describing what the client already holds, and the server answers with
 * nothing, or only what is new.
 */

/** What a client already holds, sent with a poll. */
export type Since = {
  assignment?: number;
  gameId: string;
  version: number;
  /** Highest event sequence held (sequences have gaps for private events). */
  events: number;
  /** Number of round summaries held. Early finishes revise the last summary. */
  summaries: number;
};
/** The whole answer when nothing changed since the cursor. */
export type Unchanged = { unchanged: true; version: number; serverNow: number };
export type Reply = RoomView | Unchanged;

export const unchangedReply = (
  version: number,
  serverNow: number,
): Unchanged => ({
  unchanged: true,
  version,
  serverNow,
});

export function cursorOf(view: RoomView): Since {
  return {
    gameId: view.gameId,
    assignment: view.assignment,
    version: view.version,
    events: view.state.events.at(-1)?.sequence ?? 0,
    summaries: view.state.summaries.length,
  };
}

/**
 * Server side: shrink a complete view to what this client is missing. Without
 * a usable cursor (none sent, or for a different game) the full view is sent.
 */
export function slimFor(view: RoomView, since?: Since): Reply {
  if (
    !since ||
    since.gameId !== view.gameId ||
    since.assignment !== view.assignment
  )
    return view;
  if (since.version === view.version)
    return unchangedReply(view.version, view.serverNow);
  // A viewer who saw the recap needs the revised final scores, even though
  // the number of rounds did not change.
  if (
    view.state.plannedRounds &&
    since.summaries === view.state.summaries.length
  )
    return view;
  return {
    ...view,
    state: {
      ...view.state,
      events: view.state.events.filter((e) => e.sequence > since.events),
      summaries: view.state.summaries.slice(since.summaries),
    },
    delta: {
      events: view.state.events.length,
      summaries: view.state.summaries.length,
    },
  };
}

export type Merged =
  | { kind: "view"; view: RoomView }
  | { kind: "unchanged"; serverNow: number }
  /** The reply cannot be applied to what is held; ask again without a cursor. */
  | { kind: "resync" };

/**
 * Client side: apply a reply to the view held (the one the cursor was taken
 * from). A merge is only accepted if it reproduces the server's totals, so a
 * duplicate, a gap or a stale base can never leave a corrupted history.
 */
export function mergeReply(prev: RoomView | null, reply: Reply): Merged {
  if ("unchanged" in reply)
    return prev && prev.version === reply.version
      ? { kind: "unchanged", serverNow: reply.serverNow }
      : { kind: "resync" };
  if (!reply.delta) return { kind: "view", view: reply };
  if (
    !prev ||
    prev.gameId !== reply.gameId ||
    prev.assignment !== reply.assignment
  )
    return { kind: "resync" };
  const events = [...prev.state.events, ...reply.state.events];
  const summaries = [...prev.state.summaries, ...reply.state.summaries];
  if (
    events.length !== reply.delta.events ||
    summaries.length !== reply.delta.summaries
  )
    return { kind: "resync" };
  const rest: RoomView = { ...reply };
  delete rest.delta;
  return {
    kind: "view",
    view: { ...rest, state: { ...reply.state, events, summaries } },
  };
}
