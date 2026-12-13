"use client";
import { useState } from "react";
import { citySites, type Site } from "@/lib/empire";
import { type Country, type State, projectedRoundScore } from "@/lib/classroom";
import {
  copy,
  text,
  goals,
  RESOURCE_INFO,
  type Lang,
  type Resource,
} from "@/lib/presentation";
import { portrait } from "@/lib/portrait";
import { metricInfo, type Metric, ResourceItem, SymbolIcon } from "./Symbols";

const lots: Record<Site, [number, string, string]> = {
  econ: [3, "Factory", "工場"],
  industry: [15, "Industrial district", "工業地帯"],
  trade: [75, "Freight depot", "貨物駅"],
  mil: [88, "Watchtower", "監視塔"],
  pol: [38, "Civic hall", "公会堂"],
  dip: [61, "Embassy", "大使館"],
  alliance: [51, "Alliance", "同盟"],
};
export function Stats({
  country: c,
  lang,
  tensionValue,
}: {
  country: Country;
  lang: Lang;
  tensionValue?: number;
}) {
  const [tip, setTip] = useState<Metric>();
  const withTension = tensionValue !== undefined;
  const keys: Metric[] = Object.keys(RESOURCE_INFO) as Resource[];
  if (withTension) keys.push("tension");
  return (
    <div className={"empire-stats" + (withTension ? " learning" : "")}>
      {keys.map((k) => {
        const value = k === "tension" ? tensionValue : c[k];
        return (
          <button
            key={k}
            aria-label={text(lang, metricInfo[k]) + " " + value}
            aria-expanded={tip === k}
            onClick={() => setTip(tip === k ? undefined : k)}
          >
            <ResourceItem id={k} />
            <b>{value}</b>
            <small>{text(lang, metricInfo[k])}</small>
          </button>
        );
      })}
      {tip && (
        <aside>
          <strong>{text(lang, metricInfo[tip])}</strong> ·{" "}
          {text(lang, metricInfo[tip].meaning)}
        </aside>
      )}
    </div>
  );
}
export default function Capital({
  state: s,
  country: c,
  lang,
}: {
  state: State;
  country: Country;
  lang: Lang;
}) {
  const [since] = useState(() => s.events.at(-1)?.sequence ?? 0);
  const sites = citySites(s, c),
    goal = goals(c),
    L = (en: string, ja: string) => text(lang, copy(en, ja));
  const [info, setInfo] = useState(false);
  const desc = Array.from(sites.keys())
    .map((k) => L(lots[k][1], lots[k][2]))
    .join(" · ");
  return (
    <section className="capital">
      <button
        type="button"
        className="skyline"
        style={portrait(c.name)}
        data-life={c.econ >= 9 ? "busy" : c.econ >= 8 ? "steady" : "quiet"}
        aria-label={L("City", "都市") + " · " + desc}
        aria-expanded={info}
        onClick={() => setInfo(!info)}
      >
        {Array.from(sites).map(([site, seq]) => (
          <span
            data-site={site}
            key={site}
            style={{ left: lots[site][0] + "%" }}
            className={seq > since ? "built" : ""}
          >
            <span className={"site site-" + site} />
            {(site === "industry" || site === "econ") && <i className="puff" />}
          </span>
        ))}
        <span className="traffic" aria-hidden="true" />
        <span className="city-hint">ⓘ</span>
      </button>
      {info && (
        <aside>
          {desc ||
            L(
              "Develop or agree a deal to grow your city.",
              "発展や協定で都市が成長します。",
            )}{" "}
          ·{" "}
          {L(
            "Buildings stay. Activity follows the economy.",
            "建物は残り、経済力で街の活気が変わります。",
          )}
        </aside>
      )}
      <Stats country={c} lang={lang} tensionValue={s.tension} />
      <details className="em-goal">
        <summary>
          <span>
            {c.master ? L("Occupied", "占領中") : L("Goal", "目標")}{" "}
            <SymbolIcon id={goal.resource} /> {c[goal.resource]} / {goal.target}
            {goal.target === 8 && (
              <>
                {" "}
                <SymbolIcon id="mil" /> {c.mil}/5
              </>
            )}
          </span>
          <span>
            {L("Round estimate", "ラウンド予想")} +{projectedRoundScore(c, s)}{" "}
            <SymbolIcon id="vp" />
          </span>
        </summary>
        <p>
          {c.master
            ? L("Rebuild, resist or trade.", "復興、抵抗、貿易が可能です。")
            : text(lang, goal.primary)}
        </p>
      </details>
    </section>
  );
}
