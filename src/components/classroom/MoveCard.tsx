import Image from "next/image";
import type { Country, State } from "@/lib/classroom";
import {
  costs,
  countryName,
  copy,
  text,
  themeFor,
  type ActionId,
  type ActionPresentation,
  type Lang,
  type Resource,
} from "@/lib/presentation";
import { development, fixedGains } from "@/lib/decision";
import { DevelopmentOdds } from "./DecisionPreview";
import { ItemValue, Verb } from "./Symbols";
import { treatyGain } from "./TreatyPreview";

// One family per action, shared by practice, map, decisions, reviews and receipts.
export const moveFamily = {
  BUILD_ECON: "develop",
  REBUILD: "develop",
  TRADE: "trade",
  BUILD_MIL: "military",
  WAR: "military",
  RESIST: "military",
  BUILD_DIP: "diplomacy",
  ALLIANCE: "diplomacy",
  BREAK: "diplomacy",
  BUILD_POL: "politics",
  SPY: "special",
  SPECIAL: "special",
} as const satisfies Record<ActionId, string>;

export function MoveArt({
  action,
  country,
  round,
}: {
  action: ActionPresentation;
  country: Country;
  round: number;
}) {
  const theme = themeFor(action.id, country.name, round);
  const scene =
    action.id === "SPECIAL"
      ? "cities/" + country.name
      : action.id === "SPY"
        ? "cities/globe"
        : "art/" + (theme?.art ?? action.art);
  const city = scene.startsWith("cities/");
  return (
    <span className="move-art">
      <Image
        src={`/${scene}.webp`}
        alt=""
        unoptimized
        width={city ? 881 : 960}
        height={city ? 437 : 640}
      />
    </span>
  );
}

type Props = {
  action: ActionPresentation;
  country: Country;
  state: State;
  lang: Lang;
  partner?: Country;
  advice?: string;
  disabled: boolean;
  onClick: () => void;
  className?: string;
};

export default function MoveCard({
  action,
  country: c,
  state,
  lang,
  partner,
  advice,
  disabled,
  onClick,
  className = "",
}: Props) {
  const { id } = action;
  const rule = development(c, id);
  const treaty = id === "TRADE" || id === "ALLIANCE";
  const gain = treaty ? treatyGain(state, id, c) : 0;
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  return (
    <button
      type="button"
      className={"move-card " + className}
      data-move={moveFamily[id]}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="move-layout">
        <MoveArt action={action} country={c} round={state.round} />
        {advice && (
          <span className="move-advice">
            {partner && <strong>{countryName(partner.name, lang)}</strong>}
            {advice}
          </span>
        )}
        <span className="move-effects">
          {treaty && <span className="em-sr">{L("If agreed", "成立時")}</span>}
          {Object.entries(costs(id, c, partner)).map(([key, n]) => (
            <ItemValue
              display="label"
              id={key as Resource}
              lang={lang}
              key={key}
              change={-n}
            >
              {id === "ALLIANCE" && !partner ? "−1~2" : "−" + n}
            </ItemValue>
          ))}
          {rule && (
            <ItemValue
              display="label"
              id={rule.gain}
              lang={lang}
              change={c[rule.gain] < 15 ? 1 : 0}
            >
              {rule.low === rule.high
                ? "+" + rule.low
                : "+" + rule.low + " / +" + rule.high}
            </ItemValue>
          )}
          {rule && <DevelopmentOdds country={c} action={id} lang={lang} />}
          {treaty && (
            <ItemValue
              display="label"
              id={id === "TRADE" ? "econ" : "pol"}
              lang={lang}
              change={gain}
            >
              +{gain}
            </ItemValue>
          )}
          {id === "SPECIAL" && <span>{L("Once per game", "1ゲーム1回")}</span>}
          {fixedGains(c, id)?.map(({ resource, amount }) => (
            <ItemValue
              display="label"
              key={resource}
              id={resource}
              lang={lang}
              change={amount}
            >
              +{amount}
            </ItemValue>
          ))}
        </span>
        <span className="move-label">
          <Verb id={id} lang={lang} />
        </span>
      </span>
      <span className="em-sr">{text(lang, action.title)}</span>
    </button>
  );
}
