import { SymbolIcon } from "./Symbols";
import { useState, type CSSProperties } from "react";
import {
  BLOCS,
  axisTicks,
  blocHistory,
  publicHeadlines,
  standings,
  type BlocId,
} from "@/lib/board";
import { EVENT_DECK } from "@/lib/gameEngine";
import { roundProgress } from "@/lib/progress";
import TensionMeter from "./TensionMeter";
import {
  countryName,
  copy,
  eventTitle,
  text,
  type Lang,
} from "@/lib/presentation";
import type { RoomView } from "@/lib/view";

const blocName = (id: BlocId, lang: Lang) => {
  const b = BLOCS.find((b) => b.id === id)!;
  return text(lang, copy(b.en, b.ja));
};
const blocColor = (id: BlocId): CSSProperties =>
  ({ "--bloc": `var(--bloc-${id.toLowerCase()})` }) as CSSProperties;

function Legend({ ids, lang }: { ids: BlocId[]; lang: Lang }) {
  return (
    <ul className="legend" aria-label={text(lang, copy("Groups", "グループ"))}>
      {ids.map((id) => (
        <li key={id} style={blocColor(id)}>
          <i aria-hidden="true" />
          {blocName(id, lang)}
        </li>
      ))}
    </ul>
  );
}

// Chart geometry, in SVG units. The SVG scales to its container.
const W = 800,
  H = 300,
  M = { l: 44, r: 240, t: 14, b: 36 };
const PLOT_W = W - M.l - M.r,
  PLOT_H = H - M.t - M.b;

function TrendChart({
  summaries,
  totalRounds,
  lang,
}: {
  summaries: RoomView["state"]["summaries"];
  totalRounds: number;
  lang: Lang;
}) {
  const [active, setActive] = useState<number | null>(null),
    L = (en: string, ja: string) => text(lang, copy(en, ja)),
    { rounds, series } = blocHistory(summaries),
    top = axisTicks(
      Math.max(0, ...series.flatMap((s) => s.points.map((p) => p ?? 0))),
    ),
    span = Math.max(1, totalRounds - 1),
    x = (round: number) => M.l + ((round - 1) / span) * PLOT_W,
    y = (v: number) => M.t + PLOT_H - (v / top.top) * PLOT_H,
    fmt = (v: number | null) => (v === null ? "–" : v.toFixed(1)),
    last = rounds.length - 1;
  if (!rounds.length)
    return (
      <p>
        {L(
          "The chart appears once the first round has been scored.",
          "最初のラウンドが採点されるとグラフが表示されます。",
        )}
      </p>
    );
  // End labels sit just right of each line's last point. Labels that would
  // overlap are pushed apart and joined to their line by a short leader.
  const ends = series
    .map((s) => ({
      id: s.id,
      value: s.points[last] ?? 0,
      yy: y(s.points[last] ?? 0),
    }))
    .sort((a, b) => a.yy - b.yy);
  const gap = 18,
    labelY = ends.map((e) => e.yy);
  for (let i = 1; i < labelY.length; i++)
    labelY[i] = Math.max(labelY[i], labelY[i - 1] + gap);
  const floor = M.t + PLOT_H;
  if (labelY.length && labelY[labelY.length - 1] > floor)
    labelY[labelY.length - 1] = floor;
  for (let i = labelY.length - 2; i >= 0; i--)
    labelY[i] = Math.min(labelY[i], labelY[i + 1] - gap);
  const move = (event: React.PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect(),
      at = ((event.clientX - box.left) / box.width) * W;
    let best = 0;
    rounds.forEach((r, i) => {
      if (Math.abs(x(r) - at) < Math.abs(x(rounds[best]) - at)) best = i;
    });
    setActive(best);
  };
  const shown = active === null ? null : Math.min(active, last);
  return (
    <div className="trend">
      <div className="trend-scroll">
        <div className="trend-plot">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="group"
            tabIndex={0}
            aria-label={L(
              "Average victory points per country by group, after each round. Use the arrow keys to read each round.",
              "ラウンドごとの、グループ別の国あたり平均勝利点。矢印キーで各ラウンドを確認できます。",
            )}
            onFocus={() => setActive((a) => a ?? last)}
            onBlur={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                setActive((a) =>
                  Math.max(
                    0,
                    Math.min(
                      last,
                      (a ?? last) + (e.key === "ArrowLeft" ? -1 : 1),
                    ),
                  ),
                );
              }
            }}
          >
            {top.ticks.map((v) => (
              <g key={v}>
                <line
                  x1={M.l}
                  x2={M.l + PLOT_W}
                  y1={y(v)}
                  y2={y(v)}
                  className={v === 0 ? "axis" : "grid"}
                />
                <text
                  x={M.l - 8}
                  y={y(v) + 4}
                  textAnchor="end"
                  className="tick"
                >
                  {v}
                </text>
              </g>
            ))}
            {Array.from({ length: totalRounds }, (_, i) => i + 1).map((r) => (
              <text
                key={r}
                x={x(r)}
                y={H - 14}
                textAnchor="middle"
                className="tick"
              >
                {r}
              </text>
            ))}
            <text
              x={M.l + PLOT_W / 2}
              y={H - 1}
              textAnchor="middle"
              className="tick"
            >
              {L("Round", "ラウンド")}
            </text>
            {series.map((s) => {
              const pts = s.points.flatMap((p, i) =>
                p === null ? [] : [`${x(rounds[i])},${y(p)}`],
              );
              return (
                <polyline
                  key={s.id}
                  points={pts.join(" ")}
                  className="line"
                  style={blocColor(s.id)}
                />
              );
            })}
            {shown !== null && (
              <line
                x1={x(rounds[shown])}
                x2={x(rounds[shown])}
                y1={M.t}
                y2={M.t + PLOT_H}
                className="grid"
              />
            )}
            {ends.map((e, i) => {
              const ex = x(rounds[last]);
              return (
                <g key={e.id} style={blocColor(e.id)}>
                  {Math.abs(labelY[i] - e.yy) > 2 && (
                    <line
                      x1={ex + 5}
                      y1={e.yy}
                      x2={ex + 11}
                      y2={labelY[i]}
                      className="leader"
                    />
                  )}
                  <circle cx={ex} cy={e.yy} r={4} className="dot" />
                  <text x={ex + 14} y={labelY[i] + 4} className="end-label">
                    {blocName(e.id, lang)} {fmt(e.value)}
                  </text>
                </g>
              );
            })}
            {shown !== null &&
              series.map((s) =>
                s.points[shown] === null ? null : (
                  <circle
                    key={s.id}
                    cx={x(rounds[shown])}
                    cy={y(s.points[shown] as number)}
                    r={4}
                    className="dot"
                    style={blocColor(s.id)}
                  />
                ),
              )}
            <rect
              x={M.l}
              y={M.t}
              width={PLOT_W}
              height={PLOT_H}
              fill="transparent"
              onPointerMove={move}
            />
          </svg>
          {shown !== null && (
            <div
              className="tooltip"
              role="status"
              style={{
                left: `${(x(rounds[shown]) / W) * 100}%`,
                transform:
                  x(rounds[shown]) > W / 2
                    ? "translateX(calc(-100% - 12px))"
                    : "translateX(12px)",
              }}
            >
              <small>
                {L(
                  `After round ${rounds[shown]}`,
                  `ラウンド${rounds[shown]}終了後`,
                )}
              </small>
              {series.map((s) => (
                <p key={s.id} style={blocColor(s.id)}>
                  <i aria-hidden="true" />
                  <strong>{fmt(s.points[shown])}</strong>
                  <span>{blocName(s.id, lang)}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
      <p className="chart-note">
        {L(
          "Average over the teams playing in each group.",
          "各グループで参加しているチームの平均です。",
        )}
      </p>
      <details>
        <summary>{L("Show the numbers as a table", "数値を表で見る")}</summary>
        <div className="tablewrap">
          <table>
            <caption>
              {L(
                "Average victory points per country, by group",
                "グループ別・国あたり平均勝利点",
              )}
            </caption>
            <thead>
              <tr>
                <th>{L("Round", "ラウンド")}</th>
                {series.map((s) => (
                  <th key={s.id}>{blocName(s.id, lang)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rounds.map((r, i) => (
                <tr key={r}>
                  <th>{r}</th>
                  {series.map((s) => (
                    <td key={s.id}>{fmt(s.points[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/**
 * What the class looks at on the projector. It shows only public information:
 * counts and results, never pending offers or who is still to move.
 */
export default function ProjectionBoard({
  view,
  lang,
  hideStandings = false,
}: {
  view: RoomView;
  lang: Lang;
  /** The debrief shows the full score table, so the bar list would repeat it. */
  hideStandings?: boolean;
}) {
  const s = view.state,
    L = (en: string, ja: string) => text(lang, copy(en, ja)),
    progress = roundProgress(s),
    event =
      s.round > 0 ? EVENT_DECK.find((e) => e.code === s.event) : undefined,
    lobby = s.phase === "LOBBY",
    ranked = standings(s.countries),
    top = Math.max(1, ...ranked.map((c) => c.vp)),
    blocs = BLOCS.filter((b) => ranked.some((c) => c.bloc === b.id)).map(
      (b) => b.id,
    ),
    headlines = publicHeadlines(
      s.events.filter((e) => e.category !== "GM" && !e.command?.reason),
      6,
    ).reverse();
  return (
    <div className="board">
      <section className="panel">
        <div className="panel-body">
          {lobby ? (
            <>
              <h2>{L("Waiting for teams", "チームの参加を待っています")}</h2>
              <p className="board-code">
                {L("Room code", "ルームコード")}: <strong>{view.room}</strong>
              </p>
              <ul className="joined">
                {view.teams.map((t) => (
                  <li key={t.country}>{countryName(t.country, lang)}</li>
                ))}
              </ul>
              {!view.teams.length && (
                <p>
                  {L(
                    "No teams have joined yet.",
                    "まだ参加したチームはありません。",
                  )}
                </p>
              )}
            </>
          ) : (
            <>
              <h2>
                {event
                  ? text(lang, copy(event.name_en, event.name_ja))
                  : L("This round", "このラウンド")}
              </h2>
              {event && <p>{text(lang, copy(event.desc_en, event.desc_ja))}</p>}
              <TensionMeter
                tension={s.tension}
                generalWar={s.generalWar}
                lang={lang}
                large
              />
              {progress.open && (
                <p role="status">
                  <strong>
                    {L(
                      `${progress.done} of ${progress.total} teams finished`,
                      `${progress.total}チーム中${progress.done}チームが完了`,
                    )}
                  </strong>
                </p>
              )}
              {s.phase === "BETWEEN_ROUNDS" && (
                <p>
                  {L(
                    "Round scored. Check the new standings.",
                    "ラウンドの採点が終わりました。順位を確認しましょう。",
                  )}
                </p>
              )}
              {s.phase === "FINISHED" && (
                <p>
                  {L(
                    "The game is over. These are the final standings.",
                    "ゲーム終了です。最終順位を確認しましょう。",
                  )}
                </p>
              )}
            </>
          )}
        </div>
      </section>
      <section className="panel">
        <div className="panel-body">
          <h2>
            <SymbolIcon id="world" /> {L("Latest developments", "最新の出来事")}
          </h2>
          {headlines.length ? (
            <ul className="headlines">
              {headlines.map((e) => (
                <li key={e.sequence} data-sequence={e.sequence}>
                  <small>
                    {L("Round", "ラウンド")} {e.round}
                  </small>
                  <strong>{eventTitle(e, lang)}</strong>
                  {/* Battles saved before Rules v4 have no battle data; their
                      message carries the totals. */}
                  {e.category === "WAR" &&
                    !e.battle &&
                    e.kind !== "LIBERATION" && (
                      <span>{text(lang, e.message)}</span>
                    )}
                </li>
              ))}
            </ul>
          ) : (
            <p>{L("Nothing has happened yet.", "まだ何も起きていません。")}</p>
          )}
        </div>
      </section>
      {!lobby && (
        <>
          {!hideStandings && (
            <section className="panel">
              <div className="panel-body">
                <h2>
                  <SymbolIcon id="vp" /> {L("Standings", "順位")}
                </h2>
                <p className="board-sub">
                  {L("Victory points so far", "ここまでの勝利点")}
                </p>
                <Legend ids={blocs} lang={lang} />
                <ol className="standings">
                  {ranked.map((c) => (
                    <li
                      key={c.name}
                      style={blocColor(c.bloc)}
                      title={`${countryName(c.name, lang)}: ${c.vp} · ${blocName(c.bloc, lang)}`}
                    >
                      <span className="place">{c.place}</span>
                      <span className="who">
                        {countryName(c.name, lang)}
                        {c.master && (
                          <small> · {L("occupied", "占領中")}</small>
                        )}
                      </span>
                      <span className="track">
                        <span
                          className="bar"
                          style={{ "--ratio": c.vp / top } as CSSProperties}
                        />
                        <strong>{c.vp}</strong>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </section>
          )}
          <section className="panel">
            <div className="panel-body">
              <h2>
                {L(
                  "Average victory points per country, by group",
                  "グループ別・国あたり平均勝利点",
                )}
              </h2>
              <Legend ids={blocs} lang={lang} />
              <TrendChart
                summaries={s.summaries}
                totalRounds={s.totalRounds}
                lang={lang}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
