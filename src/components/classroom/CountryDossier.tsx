import { SymbolIcon } from "./Symbols";
import { briefings } from "@/lib/briefings";
import { INITIAL_COUNTRIES } from "@/lib/gameEngine";
import {
  activeEffects,
  projectedRoundScore,
  type Country,
  type State,
} from "@/lib/classroom";
import { ORDERS_PER_ROUND } from "@/lib/rules";
import { BLOCS } from "@/lib/board";
import {
  text,
  copy,
  goals,
  allyBonusOutOfReach,
  countryName,
  RESOURCE_INFO,
  effectText,
  type Lang,
} from "@/lib/presentation";
import ResourceDisplay from "./ResourceDisplay";

function HistoricalBriefing({ name, lang }: { name: string; lang: Lang }) {
  const { home, abroad, sources } = briefings[name];
  const title = countryName(name, lang);
  return (
    <header className="dossier-cover">
      <span className="eyebrow">
        {lang === "ja" ? "歴史背景" : "Historical briefing"}
      </span>
      <h2>{lang === "ja" ? `1937年の${title}` : `${title} in 1937`}</h2>
      <div className="history-columns">
        {[home, abroad].map((points, index) => (
          <div key={index}>
            <h3>
              {text(
                lang,
                index === 0
                  ? copy("At home", "国内情勢")
                  : copy("Beyond the border", "対外関係"),
              )}
            </h3>
            <ol start={index === 0 ? 1 : home.length + 1}>
              {points.map((point) => (
                <li key={point.en}>{text(lang, point)}</li>
              ))}
            </ol>
          </div>
        ))}
      </div>
      <details className="history-sources">
        <summary>{lang === "ja" ? "参考資料" : "Historical sources"}</summary>
        <ul>
          {sources.map(({ url, name }) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noopener noreferrer">
                {name} ↗
              </a>
            </li>
          ))}
        </ul>
      </details>
    </header>
  );
}

export default function CountryDossier({
  country: c,
  state: s,
  lang,
  briefing = false,
  onReady,
  onPractice,
}: {
  country: Country;
  state: State;
  lang: Lang;
  briefing?: boolean;
  onReady?: () => void;
  onPractice?: () => void;
}) {
  const d = INITIAL_COUNTRIES.find((d) => d.name_en === c.name)!,
    g = goals(c),
    points = projectedRoundScore(c, s),
    L = (en: string, ja: string) => text(lang, copy(en, ja));
  if (briefing)
    return (
      <GameBriefing
        country={c}
        state={s}
        lang={lang}
        onReady={onReady}
        onPractice={onPractice}
      />
    );
  return (
    <section
      className="dossier panel"
      aria-label={L("Your country briefing", "自国の概要")}
    >
      <HistoricalBriefing name={c.name} lang={lang} />
      <div className="panel-body">
        <h3>{L("Your country briefing", "自国の概要")}</h3>
        <ResourceDisplay country={c} lang={lang} />
        {c.master && (
          <p className="notice">
            {L("Your country is occupied by", "現在の占領国：")}{" "}
            {countryName(c.master, lang)}.{" "}
            {L(
              "You can rebuild, trade and work towards independence.",
              "復興・貿易・抵抗で独立を目指せます。",
            )}
          </p>
        )}
        <h3>
          {L("How your country earns victory points", "自国の得点の獲得方法")}
        </h3>
        <details>
          <summary>{L("How this works", "得点の仕組み")}</summary>
          <p>
            {L(
              "Every round: 1 victory point for taking part. Independent countries also earn these bonuses:",
              "毎ラウンド、参加している国に勝利点1。独立国は次の追加点も獲得します。",
            )}
          </p>
          <ul className="goal-list">
            <li>{text(lang, g.primary)}</li>
            <li>
              {text(lang, g.secondary)}
              {allyBonusOutOfReach(c, s) &&
                " " +
                  L(
                    "This room has fewer than four countries, so this bonus is out of reach.",
                    "参加国が4か国未満のため、この追加点は獲得できません。",
                  )}
            </li>
          </ul>
        </details>
        <label className="goal-progress">
          <SymbolIcon id={g.resource} /> {text(lang, RESOURCE_INFO[g.resource])}
          : {c[g.resource]} / {g.target}
          <progress value={Math.min(c[g.resource], g.target)} max={g.target} />
        </label>
        <p className="score-line">
          {L(
            "At these levels, next round-end score:",
            "現在の状態でラウンドが終了すると：",
          )}{" "}
          <strong>
            {points}{" "}
            {L(points === 1 ? "victory point" : "victory points", "勝利点")}
          </strong>
        </p>
        <small>
          {L(
            "Includes expected tribute. This can change before the round ends.",
            "見込まれる貢納を含みます。終了までの変化によって得点は変わります。",
          )}
        </small>
        <h3>
          <SymbolIcon id="tension" /> {L("World tension", "世界の緊張度")}
        </h3>
        <p>
          {L(
            s.generalWar
              ? "General war ended the peace bonus for everyone."
              : `Tension ${s.tension}/10. Independent countries earn 3 extra points at the end at 0~4, or 1 at 5~7. Reaching 10 permanently ends the bonus.`,
            s.generalWar
              ? "全面戦争により全員の平和ボーナスがなくなりました。"
              : `緊張度${s.tension}/10。終了時に0~4なら独立国に3点、5~7なら1点追加。一度でも10に達するとボーナスは消滅します。`,
          )}
        </p>
        <h3>
          <SymbolIcon id="SPECIAL" />{" "}
          {L("Your national advantage", "国の特殊能力")}
        </h3>
        <details>
          <summary>
            {c.special
              ? L("Already used", "使用済み")
              : L("Read your special power", "特殊能力を確認")}
          </summary>
          <p>
            <strong>
              {text(lang, copy(d.special_title_en, d.special_title_ja))}
            </strong>
          </p>
          <p>
            {text(lang, copy(d.special_desc_en, d.special_desc_ja))}{" "}
            {L(
              "Uses one team action. Available once per game.",
              "チームの1行動を使用。ゲーム中1回のみ。",
            )}
          </p>
          <span className="status-label">
            {c.special
              ? L("Already used", "使用済み")
              : L("Available", "未使用")}
          </span>
          {(["DEFENCE", "IGNORE_SUPPORT", "STRAIT"] as const).flatMap((kind) =>
            activeEffects(s, c.name, kind).map((e) => (
              <p key={kind + e.untilRound}>
                <strong>{L("In force:", "効果中：")}</strong>{" "}
                {effectText(e, lang)}
              </p>
            )),
          )}
          <p className="advice">
            <strong>{L("Opening suggestion", "最初の行動のヒント")}</strong>
            <br />
            {text(lang, g.suggestion)}
          </p>
        </details>
        {onPractice && (
          <button onClick={onPractice}>
            {L("Try the 2-minute practice", "2分間の練習を試す")}
          </button>
        )}
      </div>
    </section>
  );
}

function GameBriefing({
  country: c,
  state: s,
  lang,
  onReady,
  onPractice,
}: {
  country: Country;
  state: State;
  lang: Lang;
  onReady?: () => void;
  onPractice?: () => void;
}) {
  const d = INITIAL_COUNTRIES.find((d) => d.name_en === c.name)!,
    bloc = BLOCS.find((b) => b.ideology === d.ideology)!,
    g = goals(c),
    points = projectedRoundScore(c, s),
    L = (en: string, ja: string) => text(lang, copy(en, ja));
  return (
    <section
      className="dossier panel country-briefing"
      aria-label={L("Your country briefing", "自国の概要")}
    >
      <HistoricalBriefing name={c.name} lang={lang} />
      <div className="panel-body">
        <div className="briefing-cards">
          <article className="briefing-card">
            <span className="briefing-number" aria-hidden="true">
              1
            </span>
            <h3>{L("Who you are", "自国について")}</h3>
            <p>
              <strong>{L(`${bloc.en} group`, `${bloc.ja}グループ`)}</strong>
              {" · "}
              {L(
                `Your team shares ${ORDERS_PER_ROUND} actions each round.`,
                `チームで毎ラウンド${ORDERS_PER_ROUND}回の行動を共有します。`,
              )}
            </p>
            <ResourceDisplay country={c} lang={lang} />
            {c.master && (
              <p className="notice">
                {L("Occupied by", "占領国：")} {countryName(c.master, lang)}.{" "}
                {L(
                  "You can rebuild, trade and work towards independence.",
                  "復興・貿易・抵抗で独立を目指せます。",
                )}
              </p>
            )}
          </article>
          <article className="briefing-card">
            <span className="briefing-number" aria-hidden="true">
              2
            </span>
            <h3>
              <SymbolIcon id="vp" /> {L("How you score", "得点の取り方")}
            </h3>
            <p className="briefing-goal">{text(lang, g.primary)}</p>
            <label className="goal-progress">
              <SymbolIcon id={g.resource} />{" "}
              {text(lang, RESOURCE_INFO[g.resource])}: {c[g.resource]} /{" "}
              {g.target}
              <progress
                value={Math.min(c[g.resource], g.target)}
                max={g.target}
              />
            </label>
            <p>
              {L(
                "Plus 1 victory point every round just for taking part.",
                "さらに、参加するだけで毎ラウンド勝利点1。",
              )}
            </p>
          </article>
          <article className="briefing-card">
            <span className="briefing-number" aria-hidden="true">
              3
            </span>
            <h3>
              <SymbolIcon id="SPECIAL" />{" "}
              {L("Your special power", "国の特殊能力")}
            </h3>
            <p>
              <strong>
                {text(lang, copy(d.special_title_en, d.special_title_ja))}
              </strong>
              {": "}
              {text(lang, copy(d.special_desc_en, d.special_desc_ja))}
            </p>
            <p className="hint">
              {c.special
                ? L("Already used.", "使用済みです。")
                : L(
                    "Once per game. Uses 1 team action.",
                    "ゲーム中1回のみ。チームの1行動を使用。",
                  )}
            </p>
          </article>
        </div>
        <details className="briefing-more">
          <summary>
            {L(
              "More detail: resources, world tension and a first move",
              "詳しく：資源・世界の緊張度・最初の一手",
            )}
          </summary>
          <ResourceDisplay country={c} lang={lang} explain />
          <h3>{L("A second way to score", "もう一つの得点方法")}</h3>
          <p>
            {text(lang, g.secondary)}
            {allyBonusOutOfReach(c, s) &&
              " " +
                L(
                  "This room has fewer than four countries, so this bonus is out of reach.",
                  "参加国が4か国未満のため、この追加点は獲得できません。",
                )}
          </p>
          <p className="score-line">
            {L(
              "At these levels, next round-end score:",
              "現在の状態でラウンドが終了すると：",
            )}{" "}
            <strong>
              {points}{" "}
              {L(points === 1 ? "victory point" : "victory points", "勝利点")}
            </strong>
          </p>
          <h3>
            <SymbolIcon id="tension" /> {L("World tension", "世界の緊張度")}
          </h3>
          <p>
            {L(
              s.generalWar
                ? "General war ended the peace bonus for everyone."
                : `Tension ${s.tension}/10. Independent countries earn 3 extra points at the end at 0~4, or 1 at 5~7. Reaching 10 permanently ends the bonus.`,
              s.generalWar
                ? "全面戦争により全員の平和ボーナスがなくなりました。"
                : `緊張度${s.tension}/10。終了時に0~4なら独立国に3点、5~7なら1点追加。一度でも10に達するとボーナスは消滅します。`,
            )}
          </p>
          <p className="advice">
            <strong>{L("Opening suggestion", "最初の行動のヒント")}</strong>
            <br />
            {text(lang, g.suggestion)}
          </p>
        </details>
        {onReady && (
          <button className="primary" onClick={onReady}>
            {s.phase === "LOBBY"
              ? L("Continue to solo practice", "個人練習へ進む")
              : L("Enter the command room", "作戦室へ進む")}
          </button>
        )}
        {onPractice && (
          <button onClick={onPractice}>
            {L("Try the 2-minute practice", "2分間の練習を試す")}
          </button>
        )}
      </div>
    </section>
  );
}
