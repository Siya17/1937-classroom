import { INITIAL_COUNTRIES, Ideology } from "./gameEngine";
import type { Country, Event, Summary } from "./classroom";

/**
 * The four political groups, in a fixed order. The projection board gives each
 * a fixed colour, so a group never changes colour when others are missing.
 */
export const BLOCS = [
  { id: "LIBERAL", ideology: Ideology.LIBERAL, en: "Liberal", ja: "自由主義" },
  {
    id: "FASCIST",
    ideology: Ideology.FASCIST,
    en: "Fascist",
    ja: "ファシスト",
  },
  {
    id: "COMMUNIST",
    ideology: Ideology.COMMUNIST,
    en: "Communist",
    ja: "共産主義",
  },
  { id: "NEUTRAL", ideology: Ideology.NEUTRAL, en: "Neutral", ja: "中立" },
] as const;
export type BlocId = (typeof BLOCS)[number]["id"];

export function blocOf(country: string): BlocId {
  const ideology = INITIAL_COUNTRIES.find(
    (c) => c.name_en === country,
  )?.ideology;
  return (BLOCS.find((b) => b.ideology === ideology) ?? BLOCS[3]).id;
}

/** Countries from first to last place. Equal points share a place. */
export function standings(
  countries: Pick<Country, "name" | "vp" | "master">[],
) {
  const sorted = [...countries].sort((a, b) => b.vp - a.vp);
  return sorted.map((c) => ({
    name: c.name,
    vp: c.vp,
    master: c.master,
    bloc: blocOf(c.name),
    place: 1 + sorted.filter((o) => o.vp > c.vp).length,
  }));
}

/**
 * Average victory points per country in each group after every scored round.
 * Averages keep a group with more teams from looking stronger just for having
 * more of them. A group nobody plays is left out.
 */
export function blocHistory(summaries: Pick<Summary, "round" | "resources">[]) {
  const series = BLOCS.flatMap((b) => {
    const points = summaries.map((s) => {
      const vps = Object.values(s.resources)
        .filter((c) => blocOf(c.name) === b.id)
        .map((c) => c.vp);
      return vps.length ? vps.reduce((a, v) => a + v, 0) / vps.length : null;
    });
    return points.some((p) => p !== null) ? [{ id: b.id, points }] : [];
  });
  return { rounds: summaries.map((s) => s.round), series };
}

/** Round numbers for an axis: a step of 1, 2, 5, 10... and the top it reaches. */
export function axisTicks(max: number, most = 5) {
  const step =
    [1, 2, 5, 10, 20, 50, 100, 200, 500].find(
      (s) => Math.ceil(max / s) <= most,
    ) ?? 1000;
  const top = Math.max(step, Math.ceil(max / step) * step);
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  return { ticks, top };
}

/** A teacher's start/pause/close note with no message for the class. */
export function isNoise(e: Event) {
  return e.category === "GM" && !e.command?.reason;
}
/** An event anyone in the room may see and that is worth showing. */
export function isPublicNews(e: Event) {
  return !e.visibleTo && !isNoise(e);
}
/**
 * The latest developments anyone in the room may see, newest last. Private
 * offers are left out, and so are the teacher's start/pause/close notes unless
 * they carry a message for the class.
 */
export function publicHeadlines(events: Event[], count: number) {
  return events.filter(isPublicNews).slice(-count);
}
