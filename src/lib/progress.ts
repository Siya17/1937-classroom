import { ORDERS_PER_ROUND } from "./rules";
import { heldActions, type State } from "./classroom";

/**
 * How far the class has got in the open round, for the teacher. Outside an
 * open round nobody is "done": orders reset when the next round starts.
 * Held actions can still be released, so a pending offer is not a completed move.
 */
export function roundProgress(
  s: Pick<State, "countries" | "phase"> & Partial<Pick<State, "proposals">>,
) {
  const proposals = { proposals: s.proposals ?? [] },
    open = s.phase === "RUNNING" || s.phase === "PAUSED",
    teams = open ? s.countries : [],
    done = teams.filter((c) => c.used >= ORDERS_PER_ROUND).length;
  const waiting = teams
    .filter((c) => heldActions(proposals, c.name) > 0)
    .map((c) => c.name);
  return {
    open,
    total: teams.length,
    done,
    waiting,
    /** Countries that have neither spent nor held a single action yet. */
    idle: teams
      .filter((c) => c.used === 0 && heldActions(proposals, c.name) === 0)
      .map((c) => c.name),
    allDone: waiting.length === 0 && teams.length > 0 && done === teams.length,
    used: (name: string) => s.countries.find((c) => c.name === name)?.used ?? 0,
    held: (name: string) => heldActions(proposals, name),
  };
}
