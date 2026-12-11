import { allies, type Country, type Event, type State } from "./classroom";
import { INITIAL_COUNTRIES } from "./gameEngine";
import { peaceBonus, scoringBreakdown } from "./rules";
import { isNoise, standings } from "./board";

export type Recap = {
  round: number;
  final: boolean;
  /** The country at the start of the round (after the previous close) and at its close. */
  start: Pick<Country, "econ" | "mil" | "pol" | "dip" | "vp" | "master">;
  end: Country;
  /** Victory points won while the round was open: battles, defence, liberation, adjustments. */
  duringPlay: number;
  /** Victory points awarded when the round closed. */
  atClose: number;
  /** How the close award was made up, when it can be shown exactly. */
  breakdown: {
    survival: number;
    primary: number;
    secondary: number;
    peace: number;
  } | null;
  total: number;
  place: number;
  of: number;
  /** What happened this round that involved the country, oldest first. */
  highlights: Event[];
};

/** Does this event concern `country`? */
export function involves(e: Event, country: string) {
  return (
    !!e.changes?.some((c) => c.country === country) ||
    e.battle?.attacker === country ||
    e.battle?.defender === country ||
    !!e.battle?.endedAlliances.includes(country) ||
    e.target === country ||
    e.command?.target === country ||
    e.actor === country ||
    !!e.tribute?.some((t) => t.from === country || t.to === country)
  );
}

/**
 * A team's round in numbers: what changed, where its points came from and
 * where it stands. Uses the round summaries, so it is exact for any scored
 * round. Pass `round` to look back; the latest scored round by default.
 */
export function roundRecap(
  s: Pick<
    State,
    | "summaries"
    | "events"
    | "countries"
    | "alliances"
    | "totalRounds"
    | "generalWar"
    | "tension"
  >,
  country: string,
  round = s.summaries.at(-1)?.round,
): Recap | null {
  const summary = s.summaries.find((x) => x.round === round);
  const end = summary?.resources[country];
  if (!summary || !end || round === undefined) return null;
  const previous = s.summaries.find((x) => x.round === round - 1);
  const initial = INITIAL_COUNTRIES.find((c) => c.name_en === country)!;
  const start = previous?.resources[country] ?? {
    econ: initial.econ,
    mil: initial.mil,
    pol: initial.pol,
    dip: initial.dip,
    vp: 0,
    master: null,
  };
  const atClose = summary.scores[country] ?? 0,
    final = round >= s.totalRounds,
    peace =
      final && !end.master
        ? peaceBonus(summary.tension ?? s.tension, s.generalWar)
        : 0,
    // Alliances at close are only known for the latest round.
    latest = round === s.summaries.at(-1)?.round,
    parts = latest
      ? scoringBreakdown(end, allies(s as State, country).length)
      : null,
    breakdown =
      parts && parts.total + peace === atClose
        ? {
            survival: parts.survival,
            primary: parts.primary,
            secondary: parts.secondary,
            peace,
          }
        : null,
    ranked = standings(Object.values(summary.resources));
  return {
    round,
    final,
    start,
    end,
    duringPlay: end.vp - start.vp - atClose,
    atClose,
    breakdown,
    total: end.vp,
    place: ranked.find((c) => c.name === country)?.place ?? 0,
    of: ranked.length,
    highlights: s.events.filter(
      (e) =>
        e.round === round &&
        e.category !== "ROUND" &&
        !isNoise(e) &&
        involves(e, country),
    ),
  };
}
