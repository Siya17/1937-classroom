import {
  activeEffects,
  type Country,
  type Proposal,
  type State,
} from "@/lib/classroom";
import {
  ALLY_SUPPORT,
  allianceCost,
  crossBloc,
  TRADE_COST,
  TENSION,
} from "@/lib/rules";
import { text, copy, countryName, type Lang } from "@/lib/presentation";
import { ItemValue } from "./Symbols";

export function treatyGain(state: State, kind: Proposal["kind"], c: Country) {
  const trade = kind === "TRADE";
  const resource = trade ? "econ" : "pol";
  return Math.min(
    15 - c[resource],
    1 +
      (trade && !c.master ? activeEffects(state, c.name, "STRAIT").length : 0),
  );
}

export default function TreatyPreview({
  state,
  kind,
  from,
  to,
  lang,
}: {
  state: State;
  kind: Proposal["kind"];
  from: Country;
  to: Country;
  lang: Lang;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  const trade = kind === "TRADE";
  const resource = trade ? "econ" : "pol";
  const cost = trade ? TRADE_COST : allianceCost(from.name, to.name);
  const gain = (c: Country) => treatyGain(state, kind, c);
  const a = gain(from),
    b = gain(to);
  const tension = Math.max(
    0,
    state.tension +
      (trade ? TENSION.tradeAcrossGroups : TENSION.allianceAcrossGroups),
  );
  return (
    <>
      <div className="preview-gains">
        <span>
          {L("If agreed, each team spends 1 action", "成立時、双方が1行動消費")}
        </span>
        <ItemValue id="dip" lang={lang} change={-cost}>
          −{cost}
        </ItemValue>
        {a === b ? (
          <ItemValue id={resource} lang={lang} change={a}>
            +{a}
          </ItemValue>
        ) : (
          [from, to].map((c) => (
            <span key={c.name}>
              {countryName(c.name, lang)}{" "}
              <ItemValue id={resource} lang={lang} change={gain(c)}>
                +{gain(c)}
              </ItemValue>
            </span>
          ))
        )}
        {crossBloc(from.name, to.name) && (
          <span className="item-line">
            {L("Different groups", "異なるグループ")}
            <ItemValue
              id="tension"
              lang={lang}
              change={tension - state.tension}
            >
              {state.tension} → {tension}
            </ItemValue>
          </span>
        )}
      </div>
      {!trade && (
        <p>
          {L(
            `Allies add +${ALLY_SUPPORT.each} support each, up to +${ALLY_SUPPORT.max}.`,
            `同盟国ごとに援軍＋${ALLY_SUPPORT.each}、最大＋${ALLY_SUPPORT.max}。`,
          )}
        </p>
      )}
    </>
  );
}
