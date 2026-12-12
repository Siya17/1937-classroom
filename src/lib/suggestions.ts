import {
  actionsLeft,
  allies,
  projectedRoundScore,
  treatyProposalError,
  type Country,
  type State,
} from "./classroom";
import {
  BUILD_RULES,
  TRADE_COST,
  allianceCost,
  crossBloc,
  ORDERS_PER_ROUND,
} from "./rules";
import { goals, unavailable, type ActionId } from "./presentation";

export type Suggestion = { id: ActionId; partner?: Country };
export function suggestions(s: State, c: Country): Suggestion[] {
  if (s.phase !== "RUNNING" || !actionsLeft(s, c)) return [];
  const goal = goals(c),
    before = projectedRoundScore(c, s);
  const best: Suggestion[] = [];
  const options: ActionId[] = c.master
    ? ["REBUILD", "RESIST"]
    : ["BUILD_ECON", "BUILD_MIL", "BUILD_POL", "BUILD_DIP"];
  // Evaluate both possible gains after paying. Avoid sacrificing an existing bonus.
  const builds = options
    .flatMap((id) => {
      if (unavailable(s, c, id, "en")) return [];
      const rule = BUILD_RULES[id];
      if (!rule) return [{ id, priority: id === "REBUILD" ? 5 : 0 }];
      if (c[rule.gain] >= 15) return [];
      const deltas = [1, 2].map((gain) => {
        const next = { ...c };
        next[rule.cost] -= rule.amount;
        next[rule.gain] = Math.min(15, next[rule.gain] + gain);
        return projectedRoundScore(next, s) - before;
      });
      if (deltas[0] < 0) return [];
      const relevant = id === goal.practice && c[rule.gain] < goal.target;
      return [
        {
          id,
          priority:
            deltas[0] * 8 +
            deltas[1] * 3 +
            (relevant ? 2 : 0) +
            (id === "BUILD_DIP" &&
            (c.dip < 3 || c[goal.resource] >= goal.target)
              ? 1
              : 0),
        },
      ];
    })
    .sort((a, b) => b.priority - a.priority);
  if (builds[0]) best.push({ id: builds[0].id });
  const kinds: ("ALLIANCE" | "TRADE")[] =
    c.master || (goal.resource === "econ" && c.econ < goal.target)
      ? ["TRADE", "ALLIANCE"]
      : ["ALLIANCE", "TRADE"];
  for (const id of kinds) {
    if (id === "ALLIANCE" && (c.master || allies(s, c.name).length >= 3))
      continue;
    const partner = s.countries
      .filter((t) => {
        const price =
          id === "TRADE" ? TRADE_COST : allianceCost(c.name, t.name);
        if (
          t.name === c.name ||
          t.used >= ORDERS_PER_ROUND ||
          t.dip < price ||
          c.dip < price ||
          treatyProposalError(s, c, t, id)
        )
          return false;
        if (id === "ALLIANCE" && t.master) return false;
        // Do not suggest paying away a current resource bonus.
        const next = { ...c, dip: c.dip - price };
        if (id === "TRADE") next.econ = Math.min(15, next.econ + 1);
        else next.pol = Math.min(15, next.pol + 1);
        if (projectedRoundScore(next, s) < before) return false;
        return id !== "TRADE" || c.econ < 15;
      })
      .sort(
        (a, b) =>
          Number(crossBloc(c.name, b.name)) - Number(crossBloc(c.name, a.name)),
      )[0];
    if (partner) {
      best.push({ id, partner });
      break;
    }
  }
  if (best.length < 2 && builds[1]) best.push({ id: builds[1].id });
  return best;
}
