import {
  actionsLeft,
  execute,
  projectedRoundScore,
  redactFor,
  type Country,
  type State,
  type Proposal,
} from "./classroom";
import { BUILD_RULES, TRADE_COST, allianceCost, RuleError } from "./rules";
import { goals, type ActionId } from "./presentation";

export type Suggestion = {
  id: ActionId;
  partner?: Country;
  offer?: string;
  low: number;
  high: number;
  tension: number;
  gain: number;
  priority: number;
};
const price = (p: Proposal) =>
  p.kind === "TRADE" ? TRADE_COST : allianceCost(p.from, p.to);

// Run a private, bounded copy through the real rules. A simulated partner only
// knows public commitments. The displayed projection is conditional on agreement.
export function suggestions(state: State, c: Country): Suggestion[] {
  if (state.phase !== "RUNNING" || !actionsLeft(state, c)) return [];
  const s = redactFor(
    { ...state, events: [], summaries: [], deadline: null },
    c.name,
    false,
  );
  const goal = goals(c),
    before = projectedRoundScore(c, s),
    last = s.round === s.totalRounds && actionsLeft(s, c) === 1;
  const reserved = s.proposals
    .filter((p) => p.from === c.name && p.status === "PENDING")
    .reduce((n, p) => n + price(p), 0);
  const home: Suggestion[] = [],
    abroad: Suggestion[] = [];
  const attempt = (id: ActionId, partner?: Country, offer?: string) => {
    const rule = BUILD_RULES[id];
    if (rule && c[rule.gain] === 15) return;
    if (id === "REBUILD" && c.econ === 15 && c.pol === 15) return;
    const spent =
      rule?.cost === "dip"
        ? rule.amount
        : partner
          ? id === "TRADE"
            ? TRADE_COST
            : allianceCost(c.name, partner.name)
          : 0;
    if (spent && spent + reserved > c.dip) return;
    const simulate = (roll: number) => {
      const run = (
        base: State,
        actor: string,
        command: Parameters<typeof execute>[1],
      ) =>
        execute(
          base,
          { ...command, round: s.round },
          actor,
          false,
          0,
          () => roll,
        );
      if (!partner) return run(s, c.name, { type: "ORDER", action: id });
      if (offer) return run(s, c.name, { type: "ACCEPT", proposalId: offer });
      const pending = run(s, c.name, {
        type: "PROPOSE",
        action: id,
        target: partner.name,
      });
      return run(pending, partner.name, {
        type: "ACCEPT",
        proposalId: pending.proposals.at(-1)!.id,
      });
    };
    try {
      const a = simulate(1),
        b = rule || id === "RESIST" ? simulate(10) : a;
      const next = (v: State) => v.countries.find((n) => n.name === c.name)!;
      const low = projectedRoundScore(next(a), a),
        high = projectedRoundScore(next(b), b);
      const resource = rule?.gain ?? (id === "TRADE" ? "econ" : "pol"),
        gain = next(a)[resource] - c[resource];
      if (
        !offer &&
        (low < before ||
          (partner && gain === 0 && low === before && a.tension === s.tension))
      )
        return;
      const relevant = id === goal.practice && c[goal.resource] < goal.target;
      const priority =
        (offer ? 100 : 0) +
        (low - before) * 8 +
        (high - before) * 3 +
        (relevant ? 3 : 0) +
        (s.tension - a.tension) * 2 +
        (id === "REBUILD" ? 12 : 0) +
        (id === "BUILD_DIP" &&
        !last &&
        (c.dip < 3 || c[goal.resource] >= goal.target)
          ? 2
          : 0) +
        (id === "TRADE" && goal.resource === "econ" && c.econ < goal.target
          ? 1
          : 0);
      (partner ? abroad : home).push({
        id,
        partner,
        offer,
        priority,
        low,
        high,
        tension: a.tension,
        gain,
      });
    } catch (error) {
      if (!(error instanceof RuleError)) throw error;
    }
  };
  for (const id of (c.master
    ? ["REBUILD", "RESIST"]
    : ["BUILD_ECON", "BUILD_MIL", "BUILD_POL", "BUILD_DIP"]) as ActionId[])
    attempt(id);
  for (const p of s.proposals)
    if (p.to === c.name && p.status === "PENDING") {
      const sender = s.countries.find((t) => t.name === p.from);
      if (sender) attempt(p.kind, sender, p.id);
    }
  for (const t of s.countries)
    if (t.name !== c.name) {
      if (c.econ < 15) attempt("TRADE", t);
      if (!c.master && !t.master) attempt("ALLIANCE", t);
    }
  const sort = (a: Suggestion, b: Suggestion) => b.priority - a.priority;
  home.sort(sort);
  abroad.sort(sort);
  const first = abroad[0];
  if (!home.length) return abroad.slice(0, 2);
  if (!first) return home.slice(0, 2);
  return first.offer ? [first, home[0]] : [home[0], first];
}
