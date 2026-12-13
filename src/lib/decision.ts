import {
  INITIAL_COUNTRIES,
  RESOURCE_CAP,
  type ResourceType,
} from "./gameEngine";
import { BUILD_RULES, crossBloc } from "./rules";
import type { Country, State } from "./classroom";

export const SPY_THRESHOLD = 7;
export const RESIST_THRESHOLD = 6;
export const specialCode = (c: Country) =>
  INITIAL_COUNTRIES.find((d) => d.name_en === c.name)?.special_code;
export const mobilizationCost = (c: Country) =>
  specialCode(c) === "POL_MOBILIZE" ? 1 : 0;
export function development(c: Country, action: string) {
  const rule = BUILD_RULES[action];
  if (!Object.hasOwn(BUILD_RULES, action)) return;
  const room = RESOURCE_CAP - c[rule.gain];
  return {
    ...rule,
    low: Math.min(1, room),
    high: Math.min(2, room),
    chance: (11 - rule.threshold) * 10,
  };
}

type Bonuses = Partial<Record<ResourceType, number>>;
const bonuses: Record<string, Bonuses> = {
  GER_REARM: { mil: 2 },
  USSR_ARMY: { mil: 2 },
  CZE_FORTIFY: { mil: 2 },
  USA_AID: { econ: 3 },
  IRN_OIL: { econ: 3 },
  UK_BLOCKADE: { dip: 2 },
  AUT_DIPLOMACY: { dip: 2 },
  POL_MOBILIZE: { mil: 3 },
  ITA_RALLY: { pol: 3 },
};
/** Only the immediate resource gains. Undefined means a non-resource power. */
export function fixedGains(c: Country, action: string) {
  const key = specialCode(c) ?? "";
  const gains: Bonuses | undefined =
    action === "REBUILD"
      ? { econ: 2, pol: 1 }
      : action !== "SPECIAL"
        ? undefined
        : key === "ESP_REBUILD"
          ? {
              econ: Math.max(0, 3 - c.econ),
              mil: Math.max(0, 3 - c.mil),
              dip: Math.max(0, 3 - c.dip),
              pol: Math.max(0, 3 - c.pol),
            }
          : bonuses[key];
  if (!gains) return;
  return (Object.keys(gains) as ResourceType[]).map((resource) => ({
    resource,
    amount: Math.min(RESOURCE_CAP - c[resource], gains[resource]!),
  }));
}

export function noBenefit(c: Country, action: string) {
  const build = development(c, action);
  if (build) return build.high === 0;
  if (action === "SPECIAL" && specialCode(c) === "CZE_FORTIFY") return false;
  return fixedGains(c, action)?.every((g) => g.amount === 0) ?? false;
}

export function emptyTrade(s: State, from: Country, to: Country) {
  if (
    from.econ < RESOURCE_CAP ||
    to.econ < RESOURCE_CAP ||
    (s.tension > 0 && crossBloc(from.name, to.name))
  )
    return false;
  return !s.effects.some(
    (effect) =>
      effect.kind === "STRAIT" &&
      effect.untilRound >= s.round &&
      s.countries.some(
        (c) => c.name === effect.country && !c.master && c.econ < RESOURCE_CAP,
      ),
  );
}
