import { INITIAL_COUNTRIES, Ideology, type ResourceType } from "./gameEngine";
export const BUILD_RULES: Record<
  string,
  { cost: ResourceType; gain: ResourceType; amount: number; threshold: number }
> = {
  BUILD_ECON: { cost: "dip", gain: "econ", amount: 2, threshold: 4 },
  BUILD_MIL: { cost: "econ", gain: "mil", amount: 2, threshold: 4 },
  BUILD_POL: { cost: "mil", gain: "pol", amount: 2, threshold: 5 },
  BUILD_DIP: { cost: "pol", gain: "dip", amount: 2, threshold: 5 },
};
export const TRADE_COST = 1;
/** Every team shares this many orders in a round. */
export const ORDERS_PER_ROUND = 2;
/**
 * An attack, as the engine settles it. Both sides roll one six-sided die and
 * add their military strength plus support from allies; the attacker pays
 * before rolling, so its strength is counted after the cost. A tie goes to the
 * defender. The odds preview below reads these same numbers.
 */
export const WAR_COST = { mil: 2, pol: 1 } as const;
export const ALLY_SUPPORT = { each: 2, max: 4 } as const;
export function battleStrength(military: number, allies: number) {
  return military + Math.min(ALLY_SUPPORT.max, ALLY_SUPPORT.each * allies);
}
/**
 * The attacker's exact chance to win, counted over all 36 pairs of dice.
 * `attack` and `defense` are the totals before the dice are added.
 */
export function warOdds(
  attacker: { mil: number; allies: number },
  defender: { mil: number; allies: number },
) {
  const attack = battleStrength(attacker.mil - WAR_COST.mil, attacker.allies),
    defense = battleStrength(defender.mil, defender.allies);
  let wins = 0;
  for (let a = 1; a <= 6; a++)
    for (let d = 1; d <= 6; d++) if (attack + a > defense + d) wins++;
  return { attack, defense, wins, total: 36, chance: wins / 36 };
}
export function allianceCost(a: string, b: string) {
  const x = INITIAL_COUNTRIES.find((c) => c.name_en === a)!.ideology,
    y = INITIAL_COUNTRIES.find((c) => c.name_en === b)!.ideology;
  return x === y || x === Ideology.NEUTRAL || y === Ideology.NEUTRAL ? 1 : 2;
}
export type Scorable = {
  name: string;
  econ: number;
  mil: number;
  pol: number;
  dip: number;
  master: string | null;
};
export function scoringBreakdown(c: Scorable, allies: number) {
  const ideology = INITIAL_COUNTRIES.find(
    (d) => d.name_en === c.name,
  )!.ideology;
  let primary = 0,
    secondary = 0;
  if (!c.master) {
    if (ideology === Ideology.FASCIST) {
      primary = c.mil >= 10 ? 2 : c.mil >= 9 ? 1 : 0;
      secondary = allies >= 3 ? 1 : 0;
    }
    if (ideology === Ideology.LIBERAL) {
      primary = c.econ >= 10 ? 2 : c.econ >= 9 ? 1 : 0;
      secondary = allies >= 3 ? 1 : 0;
    }
    if (ideology === Ideology.COMMUNIST) {
      primary = c.pol >= 9 ? 2 : c.pol >= 8 ? 1 : 0;
      secondary = c.mil >= 8 ? 1 : 0;
    }
    if (ideology === Ideology.NEUTRAL) {
      primary =
        c.econ >= 8 && c.mil >= 5 ? 2 : c.econ >= 7 || c.mil >= 4 ? 1 : 0;
      secondary = c.dip >= 7 ? 1 : 0;
    }
  }
  return { survival: 1, primary, secondary, total: 1 + primary + secondary };
}
export class RuleError extends Error {
  code: string;
  params: Record<string, string | number>;
  constructor(
    message: string,
    code = "ACTION_UNAVAILABLE",
    params: Record<string, string | number> = {},
  ) {
    super(message);
    this.code = code;
    this.params = params;
  }
}
