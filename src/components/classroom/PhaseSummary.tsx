import type { State } from "@/lib/classroom";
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
  if (s.phase === "BETWEEN_ROUNDS")
    return (
      <div className="score-pair">
        <div>
          <span>{L("World tension", "世界の緊張度")}</span>
          <b>
            {s.tension} / 10{" "}
            {place && L(" · Rank " + place, "・" + place + "位")}
          </b>
        </div>
        <div>
          <span>{L("Next round", "次のラウンド")}</span>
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
  return (
    <div className="score-pair">
      <div>
        <span>
          {top.length > 1
            ? L("Joint national winners", "同点優勝")
            : L("National winner", "優勝国")}
        </span>
        <b>{top.map((c) => countryName(c.name, lang)).join(" · ")}</b>
        {top[0]?.vp} {L("victory points", "勝利点")}
      </div>
      <div className={s.generalWar ? "failure" : "success"}>
        <span>{L("Class result", "クラスの結果")}</span>
        <b>
          {s.generalWar
            ? L("General war broke out", "全面戦争が勃発")
            : L("General war avoided", "全面戦争を回避")}
        </b>
        {L("Final tension", "最終緊張度")} {s.tension} / 10
      </div>
    </div>
  );
}
