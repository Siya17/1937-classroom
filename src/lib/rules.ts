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
/** Each country may attack this many times in a round. */
export const ATTACKS_PER_ROUND = 1;
/** What a decided battle does. The damage is kept below the old 3/3 so a small country survives a first defeat. */
export const WAR_RESULT = {
  victoryPoints: 3,
  damage: { econ: 2, mil: 2 },
  /** The most economy a winning attacker takes. */
  loot: 2,
  /** What an attacker that loses gives up, and what the defender earns. */
  defeatMilitaryLoss: 2,
  defenderPoints: 2,
  /** For each country a conquest frees from the defeated occupier. */
  liberationPoints: 2,
} as const;
/** Allies a Liberal or Fascist country needs for its second bonus. */
export const ALLIES_FOR_BONUS = 3;
export function battleStrength(military: number, allies: number) {
  return military + Math.min(ALLY_SUPPORT.max, ALLY_SUPPORT.each * allies);
}
/**
 * The attacker's exact chance to win, counted over all 36 pairs of dice.
 * `attack` and `defense` are the totals before the dice are added.
 * `ignoreSupport` is Japan's Imperial Sphere; `bonus` is a defender's fortifications.
 */
export function warOdds(
  attacker: { mil: number; allies: number; ignoreSupport?: boolean },
  defender: { mil: number; allies: number; bonus?: number },
) {
  const attack = battleStrength(attacker.mil - WAR_COST.mil, attacker.allies),
    defense =
      battleStrength(
        defender.mil,
        attacker.ignoreSupport ? 0 : defender.allies,
      ) + (defender.bonus ?? 0);
  let wins = 0;
  for (let a = 1; a <= 6; a++)
    for (let d = 1; d <= 6; d++) if (attack + a > defense + d) wins++;
  return { attack, defense, wins, total: 36, chance: wins / 36 };
}

/**
 * World tension: a number every team shares. War and spying push it up; trade
 * and alliances between different groups push it down. At the top, general war
 * breaks out; if it is low when the game ends, every independent country is
 * rewarded.
 */
export const TENSION = {
  start: 3,
  max: 10,
  warWon: 2,
  warLost: 1,
  conquest: 1,
  spyCaught: 1,
  allianceBroken: 1,
  tradeAcrossGroups: -1,
  allianceAcrossGroups: -1,
  peaceEvent: -1,
  /** Economy every independent country loses at the start of each round once general war has begun. */
  generalWarEconomyLoss: 1,
} as const;
/** Highest tension that still counts as calm, and as merely rising. */
export const CALM_MAX = 4;
export const RISING_MAX = 7;
/** Victory points for every independent country when the last round closes. */
export function peaceBonus(tension: number, generalWar: boolean) {
  if (generalWar) return 0;
  return tension <= CALM_MAX ? 3 : tension <= RISING_MAX ? 1 : 0;
}
/** How worried the world is, for labels and colours. */
export function tensionZone(tension: number, generalWar: boolean) {
  if (generalWar) return "WAR" as const;
  return tension <= CALM_MAX
    ? ("CALM" as const)
    : tension <= RISING_MAX
      ? ("RISING" as const)
      : ("DANGER" as const);
}
export type EffectKind = "DEFENCE" | "IGNORE_SUPPORT" | "STRAIT";

export function ideologyOf(country: string) {
  return INITIAL_COUNTRIES.find((c) => c.name_en === country)!.ideology;
}
/** True when the two countries belong to different political groups. */
export function crossBloc(a: string, b: string) {
  return ideologyOf(a) !== ideologyOf(b);
}
/**
 * What an occupied country may do. It may still trade (but not make
 * alliances). China's Guerrilla Mobilization is the one national advantage
 * that works under occupation.
 */
export function occupiedActions(country: string) {
  const code = INITIAL_COUNTRIES.find(
    (c) => c.name_en === country,
  )?.special_code;
  return code === "CHN_GUERRILLA"
    ? ["REBUILD", "RESIST", "TRADE", "SPECIAL"]
    : ["REBUILD", "RESIST", "TRADE"];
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
      secondary = allies >= ALLIES_FOR_BONUS ? 1 : 0;
    }
    if (ideology === Ideology.LIBERAL) {
      primary = c.econ >= 10 ? 2 : c.econ >= 9 ? 1 : 0;
      secondary = allies >= ALLIES_FOR_BONUS ? 1 : 0;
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
