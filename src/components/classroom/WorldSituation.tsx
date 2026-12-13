import { actionRoll, RollReveal } from "./RollReveal";
import { SymbolIcon, ItemValue } from "./Symbols";
import { useState } from "react";
import { allies, type State } from "@/lib/classroom";
import { isNoise } from "@/lib/board";
import TensionMeter from "./TensionMeter";
import {
  RESOURCE_INFO,
  text,
  copy,
  countryName,
  eventTitle,
  type Lang,
  type Resource,
} from "@/lib/presentation";
function ScorePath({
  state: s,
  name,
  lang,
}: {
  state: State;
  name: string;
  lang: Lang;
}) {
  const series = [0, ...s.summaries.map((r) => r.resources[name]?.vp ?? 0)];
  const max = Math.max(1, ...s.countries.map((c) => c.vp));
  const label =
    text(lang, copy("Total points by round", "各回の合計点")) +
    " · " +
    series.join(" → ");
  return (
    <svg
      width="115"
      height="30"
      style={{ display: "block", maxWidth: "100%" }}
      viewBox="0 0 115 30"
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      <polyline
        stroke="currentColor"
        strokeWidth="2"
        fill="none"
        points={series
          .map((n, i) =>
            [2 + (111 * i) / (series.length - 1), 28 - (26 * n) / max].join(
              ",",
            ),
          )
          .join(" ")}
      />
    </svg>
  );
}

export default function WorldSituation({
  state: s,
  lang,
  standingsOnly = false,
}: {
  state: State;
  lang: Lang;
  standingsOnly?: boolean;
}) {
  const [limit, setLimit] = useState(12);
  const [legend, setLegend] = useState<Resource>();
  const [filter, setFilter] = useState("ALL"),
    L = (en: string, ja: string) => text(lang, copy(en, ja)),
    sorted = [...s.countries].sort((a, b) => b.vp - a.vp);
  const summary = s.summaries.at(-1);
  const columns = standingsOnly
    ? (["vp"] as const)
    : (Object.keys(RESOURCE_INFO) as Resource[]);
  const categories = {
    ALL: copy("All developments", "すべての出来事"),
    ACTION: copy("Country decisions", "国の行動"),
    TREATY: copy("Diplomatic agreements", "外交の合意"),
    WAR: copy("Battles and liberation", "戦闘と解放"),
    EVENT: copy("World events", "世界の出来事"),
    ROUND: copy("Round summaries", "ラウンドの得点"),
    GM: copy("Teacher announcements", "教員からの連絡"),
  };
  const history = standingsOnly
    ? []
    : s.events.filter(
        (e) => !isNoise(e) && (filter === "ALL" || e.category === filter),
      );
  return (
    <>
      <section className="panel">
        <div className="panel-body tablewrap">
          <h2>
            <SymbolIcon id={standingsOnly ? "vp" : "world"} />{" "}
            {standingsOnly
              ? L("Standings", "順位表")
              : L("World situation", "世界の状況")}
          </h2>
          {!standingsOnly && (
            <TensionMeter
              tension={s.tension}
              generalWar={s.generalWar}
              lang={lang}
            />
          )}
          <table className={standingsOnly ? "scores-table" : "world-table"}>
            {!standingsOnly && legend && (
              <caption>
                <SymbolIcon id={legend} />{" "}
                <strong>{text(lang, RESOURCE_INFO[legend])}</strong>
                {" · "}
                {text(lang, RESOURCE_INFO[legend].meaning)}
              </caption>
            )}
            <thead>
              <tr>
                <th>
                  {standingsOnly ? (
                    L("Place", "順位")
                  ) : (
                    <>
                      <span aria-hidden="true">#</span>
                      <span className="em-sr">{L("Place", "順位")}</span>
                    </>
                  )}
                </th>
                <th>{L("Country", "国")}</th>
                {standingsOnly && summary && (
                  <th>
                    <span className="long-label">
                      {L("At round close", "ラウンド終了時の加点")}
                    </span>
                    <span className="short-label">{L("Gain", "加点")}</span>
                  </th>
                )}
                {columns.map((r) => (
                  <th key={r}>
                    {standingsOnly ? (
                      <>
                        <SymbolIcon id="vp" /> {L("Total", "合計")}
                      </>
                    ) : (
                      <button
                        type="button"
                        className="item-value"
                        title={text(lang, RESOURCE_INFO[r])}
                        aria-label={text(lang, RESOURCE_INFO[r])}
                        aria-pressed={legend === r}
                        onClick={() => setLegend(legend === r ? undefined : r)}
                      >
                        <SymbolIcon id={r} />
                        <span className="world-label">
                          {text(lang, RESOURCE_INFO[r])}
                        </span>
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => (
                <tr key={c.name}>
                  <td>{sorted.findIndex((t) => t.vp === c.vp) + 1}</td>
                  <th>
                    {countryName(c.name, lang)}
                    {standingsOnly &&
                      s.summaries.length > 1 &&
                      s.phase !== "BETWEEN_ROUNDS" && (
                        <ScorePath state={s} name={c.name} lang={lang} />
                      )}
                    {!standingsOnly && (
                      <small>
                        {c.master
                          ? L("Occupied by", "占領国：") +
                            " " +
                            countryName(c.master, lang)
                          : L("Independent", "独立")}
                        <br />
                        {L("Allies", "同盟国")}:{" "}
                        {allies(s, c.name)
                          .map((n) => countryName(n, lang))
                          .join(", ") || L("None", "なし")}
                      </small>
                    )}
                  </th>
                  {standingsOnly && summary && (
                    <td>+{summary.scores[c.name]}</td>
                  )}
                  {columns.map((r) => (
                    <td key={r}>{c[r]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {!standingsOnly && (
        <section className="panel">
          <div className="panel-body">
            <h2>
              <SymbolIcon id="offers" />{" "}
              {L("Dispatch history", "これまでの連絡")}
            </h2>
            <label>
              {L("Show developments", "表示する出来事")}
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                {Object.entries(categories).map(([key, label]) => (
                  <option key={key} value={key}>
                    {text(lang, label)}
                  </option>
                ))}
              </select>
            </label>
            {history
              .slice(-limit)
              .reverse()
              .map((e) => (
                <article className="dispatch" key={e.sequence}>
                  <small>
                    {L("Round", "ラウンド")} {e.round} ·{" "}
                    {new Date(e.at).toLocaleTimeString()}
                  </small>
                  <h3>{eventTitle(e, lang)}</h3>
                  {e.changes?.map((change) => (
                    <p key={change.country}>
                      {countryName(change.country, lang)}:{" "}
                      {(Object.keys(RESOURCE_INFO) as Resource[])
                        .filter((r) => change.before[r] !== change.after[r])
                        .map((r) => {
                          const delta = change.after[r] - change.before[r];
                          return (
                            <ItemValue
                              id={r}
                              lang={lang}
                              key={r}
                              change={delta}
                            >
                              {delta > 0 ? "+" : ""}
                              {delta}
                            </ItemValue>
                          );
                        })}
                      {change.before.master !== change.after.master
                        ? " · " +
                          (change.after.master
                            ? L("Occupied", "占領中")
                            : L("Independent", "独立"))
                        : ""}
                    </p>
                  ))}
                  {e.tension && (
                    <p>
                      <SymbolIcon id="tension" />{" "}
                      {L("World tension", "世界の緊張度")}: {e.tension.before} →{" "}
                      {e.tension.after}
                    </p>
                  )}
                  {e.worldDraw && (
                    <p>
                      <SymbolIcon id="world" />{" "}
                      {L("Chance at draw", "抽選時の確率")} 1 /{" "}
                      {e.worldDraw.choices}
                    </p>
                  )}
                  {actionRoll(e) && (
                    <details>
                      <summary>
                        {L("See die results", "サイコロの結果を見る")}
                      </summary>
                      <RollReveal event={e} lang={lang} />
                    </details>
                  )}
                </article>
              ))}
            {history.length > limit && (
              <button onClick={() => setLimit((n) => n + 12)}>
                {L("Show earlier events", "以前の出来事を見る")}
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
