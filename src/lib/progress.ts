import type { State } from "./classroom";
import { ORDERS_PER_ROUND } from "./rules";

/**
 * How far the class has got in the open round, for the teacher. Outside an
 * open round nobody is "done": orders reset when the next round starts.
 */
export function roundProgress(s: Pick<State, "countries" | "phase">) {
  const open = s.phase === "RUNNING" || s.phase === "PAUSED",
    teams = open ? s.countries : [],
    done = teams.filter((c) => c.used >= ORDERS_PER_ROUND).length;
  return {
    open,
    total: teams.length,
    done,
    /** Countries that have not used a single order yet. */
    idle: teams.filter((c) => c.used === 0).map((c) => c.name),
    allDone: teams.length > 0 && done === teams.length,
    used: (name: string) => s.countries.find((c) => c.name === name)?.used ?? 0,
  };
}
