import { useId } from "react";
import type { State } from "@/lib/classroom";
import { roundRecap } from "@/lib/recap";
import {
  RESOURCE_INFO,
  copy,
  countryName,
  eventTitle,
  text,
  type Lang,
} from "@/lib/presentation";

const RESOURCES = ["econ", "mil", "pol", "dip"] as const;

/**
 * A team's round at a glance: points won during the round, the round-close
 * award and the new total, how resources moved, and what happened to it.
 */
export default function RoundRecap({
  state: s,
  country,
  lang,
  practice = false,
}: {
  state: State;
  country: string;
  lang: Lang;
  /** Shown inside the practice, next to the real recap on the dashboard. */
  practice?: boolean;
}) {
  const titleId = useId(),
    recap = roundRecap(s, country),
    L = (en: string, ja: string) => text(lang, copy(en, ja));
  if (!recap) return null;
  const signed = (n: number) => (n > 0 ? "+" + n : String(n)),
    b = recap.breakdown;
  return (
    <section
      id={practice ? undefined : "round-recap"}
      className="panel recap"
      tabIndex={-1}
      aria-labelledby={titleId}
    >
      <div className="panel-body">
        <p className="eyebrow">{countryName(country, lang)}</p>
        <h2 id={titleId}>
          {recap.final
            ? L("Your final round", "最終ラウンドの振り返り")
            : L(
                `Your round ${recap.round}`,
                `ラウンド${recap.round}の振り返り`,
              )}
        </h2>
        {s.proposals.some(
          (p) =>
            p.status === "EXPIRED" &&
            p.round === recap.round &&
            (p.from === country || p.to === country),
        ) && (
          <p>
            {L(
              "Unanswered offers expired. Neither team paid for them.",
              "未回答の提案は期限切れです。どちらのチームも資源を消費していません。",
            )}
          </p>
        )}
        <dl className="recap-score">
          <div>
            <dt>{L("During the round", "ラウンド中")}</dt>
            <dd>{signed(recap.duringPlay)}</dd>
            <small>
              {L("Battles, defence, liberation", "戦闘・防衛・解放など")}
            </small>
          </div>
          <div>
            <dt>{L("At round close", "ラウンド終了時")}</dt>
            <dd>{signed(recap.atClose)}</dd>
            {b && (
              <small>
                {L(
                  `${b.survival} for taking part + ${b.primary + b.secondary} goal bonus${b.peace ? ` + ${b.peace} peace bonus` : ""}`,
                  `参加${b.survival} + 目標${b.primary + b.secondary}${b.peace ? ` + 平和${b.peace}` : ""}`,
                )}
              </small>
            )}
          </div>
          <div className="recap-total">
            <dt>{L("Total", "合計")}</dt>
            <dd>{recap.total}</dd>
            <small>
              {L(
                `Place ${recap.place} of ${recap.of}`,
                `${recap.of}か国中${recap.place}位`,
              )}
            </small>
          </div>
        </dl>
        <h3>{L("Your resources", "自国の資源")}</h3>
        <ul className="recap-resources">
          {RESOURCES.map((r) => {
            const from = recap.start[r],
              to = recap.end[r];
            return (
              <li
                key={r}
                className={to > from ? "gain" : to < from ? "loss" : ""}
              >
                <span aria-hidden="true">{RESOURCE_INFO[r].icon}</span>{" "}
                {text(lang, RESOURCE_INFO[r])}: {from} → <strong>{to}</strong>
              </li>
            );
          })}
        </ul>
        {recap.end.master && (
          <p className="notice">
            {L("Occupied by", "占領国：")} {countryName(recap.end.master, lang)}
          </p>
        )}
        <h3>{L("What happened to you", "自国に起きたこと")}</h3>
        {recap.highlights.length ? (
          <ol className="recap-events">
            {recap.highlights.map((e) => (
              <li key={e.sequence}>{eventTitle(e, lang)}</li>
            ))}
          </ol>
        ) : (
          <p>
            {L(
              "A quiet round: nothing else affected your country.",
              "静かなラウンドでした。自国に影響した出来事はありません。",
            )}
          </p>
        )}
      </div>
    </section>
  );
}
