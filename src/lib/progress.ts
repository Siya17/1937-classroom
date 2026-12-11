import { actionsLeft, heldActions, type State } from "./classroom";

/**
 * How far the class has got in the open round, for the teacher. Outside an
 * open round nobody is "done": orders reset when the next round starts.
 * An action held by an offer waiting for a reply counts as committed, so a
 * team with one action spent and one held has nothing left to do.
 */
export function roundProgress(
  s: Pick<State, "countries" | "phase"> & Partial<Pick<State, "proposals">>,
) {
  const proposals = { proposals: s.proposals ?? [] },
    open = s.phase === "RUNNING" || s.phase === "PAUSED",
    teams = open ? s.countries : [],
    done = teams.filter((c) => actionsLeft(proposals, c) === 0).length;
  return {
    open,
    total: teams.length,
    done,
    /** Countries that have neither spent nor held a single action yet. */
    idle: teams
      .filter((c) => c.used === 0 && heldActions(proposals, c.name) === 0)
      .map((c) => c.name),
    allDone: teams.length > 0 && done === teams.length,
    used: (name: string) => s.countries.find((c) => c.name === name)?.used ?? 0,
    held: (name: string) => heldActions(proposals, name),
  };
}
