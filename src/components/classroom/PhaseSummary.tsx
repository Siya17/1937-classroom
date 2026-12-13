import { SymbolIcon, Crest } from "./Symbols";
import type { State } from "@/lib/classroom";
import { portrait } from "@/lib/portrait";
import { bulletins } from "@/lib/bulletins";
import { TENSION } from "@/lib/rules";
import { standings } from "@/lib/board";
import { copy, text, countryName, type Lang } from "@/lib/presentation";

export default function PhaseSummary({
  state: s,
  lang,
  clock,
  country,
}: {
  state: State;
  lang: Lang;
  clock: React.ReactNode;
  country?: string;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  const ranked = standings(s.countries),
    top = ranked.filter((c) => c.place === 1);
  const place = ranked.find((c) => c.name === country)?.place;
  if (s.phase === "BETWEEN_ROUNDS") {
    const previous = s.summaries.at(-2),
      start = previous?.tension ?? TENSION.start,
      old = previous ? standings(Object.values(previous.resources)) : [];
    const news = bulletins(s, lang).sort(
      (a, b) => b.priority - a.priority || b.id - a.id,
    )[0];
    return (
      <div className="score-pair">
        <article className="press">
          <strong>
            {L("The Evening Edition", "夕刊")} · {L("Round", "ラウンド")}{" "}
            {s.round}
          </strong>
          <h3>
            {news?.headline ??
              L(
                "The round closes with " +
                  countryName(top[0].name, "en") +
                  " in " +
                  (top.length > 1 ? "joint first" : "first place"),
                countryName(top[0].name, "ja") +
                  "が" +
                  (top.length > 1 ? "同率" : "") +
                  "首位で終了",
              )}
          </h3>
          <p>
            {ranked
              .filter((r) =>
                country
                  ? r.name === country
                  : r.place <= 3 ||
                    old.find((o) => o.name === r.name)?.place !== r.place,
              )
              .map((r) => {
                const prior = old.find((o) => o.name === r.name)?.place;
                return (
                  countryName(r.name, lang) +
                  " " +
                  (prior ? "#" + prior + " → " : "") +
                  "#" +
                  r.place
                );
              })
              .join("  ·  ")}
          </p>
        </article>
        <div>
          <span>
            <SymbolIcon id="tension" /> {L("World tension", "世界の緊張度")}
          </span>
          <b>
            {start} → {s.tension} / 10{" "}
            {place && L(" · Rank " + place, "・" + place + "位")}
          </b>
        </div>
        <div>
          <span>
            <SymbolIcon id="timer" /> {L("Next round", "次のラウンド")}
          </span>
          <b>
            {s.automatic
              ? s.deadline === null
                ? L("Paused", "一時停止")
                : clock
              : L("Waiting for teacher", "教員の開始待ち")}
          </b>
        </div>
      </div>
    );
  }
  return (
    <div className="score-pair">
      <div
        className="winner"
        style={top[0] ? portrait(top[0].name) : undefined}
      >
        <span>
          {top.length > 1
            ? L("Joint national winners", "同点優勝")
            : L("National winner", "優勝国")}
        </span>
        <b>
          {top.map((c) => (
            <Crest key={c.name} name={c.name} />
          ))}{" "}
          {L(
            top.map((c) => countryName(c.name, "en")).join(" · "),
            top.map((c) => countryName(c.name, "ja")).join(" · "),
          )}
        </b>
        <SymbolIcon id="vp" /> {top[0]?.vp} {L("victory points", "勝利点")}
      </div>
      <div className={s.generalWar ? "failure" : "success"}>
        <span>
          <SymbolIcon id={s.generalWar ? "WAR" : "peace"} />{" "}
          {L("Class result", "クラスの結果")}
        </span>
        <b>
          {s.generalWar
            ? L("General war broke out", "全面戦争が勃発")
            : L("General war avoided", "全面戦争を回避")}
        </b>
        <SymbolIcon id="tension" /> {L("Final tension", "最終緊張度")}{" "}
        {s.tension} / 10
      </div>
    </div>
  );
}
