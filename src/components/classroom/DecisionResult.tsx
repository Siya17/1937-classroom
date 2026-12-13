"use client";
import { development, fixedGains } from "@/lib/decision";
import { RollReveal } from "./RollReveal";
import { moveFamily } from "./MoveCard";
import { useState } from "react";
import {
  changeTone,
  metricInfo,
  type Metric,
  ResourceItem,
  SymbolIcon,
  verbs,
} from "./Symbols";
import { miniatures } from "@/lib/portrait";
import { awards, medalTypes } from "@/lib/bulletins";
import { netChange, tensionLine } from "@/lib/outcome";
import {
  ACTIONS,
  RESOURCE_INFO,
  countryName,
  copy,
  text,
  eventTitle,
  goals,
  type Lang,
} from "@/lib/presentation";
import type { State } from "@/lib/classroom";

function ResultItems({
  net,
  action,
  tension,
  estimate,
  lang,
  practice,
  country,
}: {
  net: ReturnType<typeof netChange>;
  action?: string;
  tension?: { before: number; after: number };
  estimate?: [number, number];
  lang: Lang;
  practice: boolean;
  country: string;
}) {
  const [selected, setSelected] = useState<Metric>();
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  const goal = goals({ name: country });
  const metrics: { key: Metric; before: number; after: number }[] = [];
  if (net) {
    const build = action && development(net.before, action);
    const gains = action && fixedGains(net.before, action);
    const order: (keyof typeof RESOURCE_INFO)[] = build
      ? [build.cost, build.gain]
      : ["dip", "econ", "mil", "pol", "vp"];
    for (const key of order) {
      const before = net.before[key],
        after = net.after[key];
      if (
        before !== after ||
        build ||
        (gains && gains.some((g) => g.resource === key)) ||
        (practice && (key === "econ" || key === "dip"))
      )
        metrics.push({ key, before, after });
    }
  }
  if (tension) metrics.push({ key: "tension", ...tension });
  const title = (key: Metric) => text(lang, metricInfo[key]);
  return (
    <>
      {metrics.length > 0 && (
        <div className="delta-row">
          {metrics.map(({ key, before, after }) => {
            const change = after - before;
            const tone = changeTone(key, change);
            return (
              <button
                key={key}
                data-change={tone}
                type="button"
                aria-label={title(key) + " " + before + " → " + after}
                aria-expanded={selected === key}
                title={title(key)}
                onClick={() => setSelected(selected === key ? undefined : key)}
              >
                <ResourceItem id={key} />
                <span className="delta-title">{title(key)}</span>
                <b>
                  {before} → {after}
                </b>
                <small className={tone}>
                  {change > 0
                    ? "+" + change
                    : change < 0
                      ? "−" + Math.abs(change)
                      : "±0"}
                </small>
              </button>
            );
          })}
        </div>
      )}
      {selected && (
        <p className="item-help">
          <b>{title(selected)}</b> · {text(lang, metricInfo[selected].meaning)}
        </p>
      )}
      {estimate && net && (
        <details className="estimate-line">
          <summary>
            <span>
              <ResourceItem id={goal.resource} />
              <span>
                {title(goal.resource)} {net.after[goal.resource]}
              </span>
              <span>
                · {L("Goal", "目標")} {goal.target}
              </span>
              {goal.target === 8 && (
                <>
                  <ResourceItem id="mil" />
                  <span>{title("mil")}</span>
                  {net.after.mil}/5
                </>
              )}
            </span>
            <span>
              <ResourceItem id="vp" />
              {L("Estimated round points", "ラウンド予想点")}{" "}
              <b>
                {estimate[0]} → {estimate[1]}
              </b>
            </span>
          </summary>
          <p>
            {L(
              practice
                ? "Practice awards no points."
                : "These points are awarded at round close.",
              practice
                ? "練習では得点が加算されません。"
                : "得点はラウンド終了時に確定します。",
            )}{" "}
            {text(lang, goal.primary)}
          </p>
        </details>
      )}
    </>
  );
}

export default function DecisionResult({
  state: s,
  country,
  lang,
  practice = false,
}: {
  state: State;
  country: string;
  lang: Lang;
  practice?: boolean;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  const e = s.events.findLast(
    (e) =>
      (miniatures || e.round === s.round) &&
      (e.actor === country ||
        (e.command?.type === "PROPOSE" &&
          s.proposals.some(
            (p) =>
              p.id === "proposal-" + e.sequence + "-" + e.round &&
              p.to === country &&
              p.status === "EXPIRED",
          )) ||
        (e.command?.type === "ACCEPT" &&
          s.proposals.some(
            (p) => p.id === e.command?.proposalId && p.from === country,
          )) ||
        (["DECLINE", "CANCEL"].includes(e.command?.type ?? "") &&
          e.visibleTo?.includes(country)) ||
        ((e.battle || e.kind === "SPY_CAUGHT" || e.kind === "SABOTAGE") &&
          e.changes?.some((c) => c.country === country))),
  );
  if (!e) return null;
  const won = practice
    ? []
    : awards(s).filter(
        (a) => a.country === country && a.sequence === e.sequence,
      );
  const cmd = e.command ?? { type: "SYNC" },
    offer = s.proposals.find(
      (p) =>
        p.id ===
        (cmd.type === "PROPOSE"
          ? "proposal-" + e.sequence + "-" + e.round
          : cmd.proposalId),
    ),
    pending = cmd.type === "PROPOSE",
    kind = offer?.kind ?? cmd.action;
  const partner = offer
    ? offer.from === country
      ? offer.to
      : offer.from
    : cmd.target;
  const action = ACTIONS.find((a) => a.id === kind);
  const status = pending
    ? L("Offer sent", "提案送信済み")
    : cmd.type === "ACCEPT"
      ? L("Agreed", "成立")
      : cmd.type === "DECLINE"
        ? L("Declined", "拒否")
        : cmd.type === "CANCEL"
          ? L("Cancelled", "撤回")
          : "";
  const name =
    e.battle || !action
      ? eventTitle(e, lang)
      : [
          status,
          text(lang, action.title),
          partner && countryName(partner, lang),
        ]
          .filter(Boolean)
          .join(" · ");
  const group = s.events.filter(
    (other) =>
      other === e ||
      (!!e.battle &&
        other.kind === "LIBERATION" &&
        other.at === e.at &&
        other.actor === e.actor),
  );
  const net = netChange(group, country),
    tension = tensionLine(group, lang),
    estimate = e.changes?.find(
      (change) => change.country === country,
    )?.estimate;

  const detail = (
    <div>
      {practice && action ? (
        <header className="practice-outcome">
          <h3>
            <SymbolIcon id={action.id} /> {text(lang, verbs[action.id])}
            {partner && " · " + countryName(partner, lang)}
          </h3>
          <strong>{L("Practice", "練習")}</strong>
        </header>
      ) : (
        <h3>
          {action && <SymbolIcon id={action.id} />} {name}
        </h3>
      )}
      <RollReveal event={e} lang={lang} />
      {won.map((m) => (
        <strong key={m.medal}>
          <SymbolIcon id="medal" /> {L("Medal earned", "メダル獲得")} ·{" "}
          {text(lang, medalTypes[m.medal][0])}
        </strong>
      ))}
      {pending ? (
        <p>
          {L(
            "One action held. No influence spent. Both teams pay only if accepted.",
            "行動1回を確保。まだ外交力は消費していません。合意した場合のみ双方が支払います。",
          )}
        </p>
      ) : (
        <ResultItems
          lang={lang}
          practice={practice}
          country={country}
          net={net}
          action={action?.id}
          estimate={estimate}
          tension={
            tension
              ? e.tension
              : practice
                ? { before: s.tension, after: s.tension }
                : undefined
          }
        />
      )}
    </div>
  );
  if (practice || !miniatures)
    return (
      <section
        data-move={action && moveFamily[action.id]}
        className="decision-result"
        role="status"
        key={e.sequence}
      >
        {detail}
      </section>
    );
  const ended =
    offer?.status === "EXPIRED" ||
    offer?.status === "CANCELLED" ||
    offer?.status === "DECLINED";
  const label = ended
    ? offer?.status === "EXPIRED"
      ? L("Expired", "期限切れ")
      : offer?.status === "DECLINED"
        ? L("Declined", "拒否")
        : L("Withdrawn", "撤回")
    : pending
      ? L("Pending", "返答待ち")
      : status ||
        (e.battle ? name : action ? text(lang, verbs[action.id]) : name);
  return (
    <details
      key={e.sequence}
      data-move={action && moveFamily[action.id]}
      className="decision-result result-strip"
    >
      <summary>
        <span role="status">
          {e.round !== s.round && (
            <small>
              {L("Round", "回")} {e.round} ·{" "}
            </small>
          )}
          <b>
            {action && <SymbolIcon id={action.id} />} {label}
            {!e.battle && partner && " · " + countryName(partner, lang)}
          </b>
          {pending && !ended && (
            <span>
              <SymbolIcon id="lock" /> 1 · {L("No cost yet", "未消費")}
            </span>
          )}
          {!ended &&
            net &&
            (["econ", "dip", "mil", "pol", "vp"] as const).map((r) => {
              const delta = net.after[r] - net.before[r];
              return delta ? (
                <span key={r} className={delta > 0 ? "rise" : "fall"}>
                  <SymbolIcon id={r} />
                  <span>{text(lang, RESOURCE_INFO[r])}</span>
                  {delta > 0 ? "+" : ""}
                  {delta}
                </span>
              ) : null;
            })}
          {e.tension && (
            <span>
              <SymbolIcon id="tension" />
              <span>{L("World tension", "世界の緊張度")}</span>
              {e.tension.before} → {e.tension.after}
            </span>
          )}
          {won.map((m) => (
            <span key={m.medal}>
              <SymbolIcon id="medal" />
              {text(lang, medalTypes[m.medal][0])}
            </span>
          ))}
        </span>
      </summary>
      {ended ? (
        <p>{L("Offer closed. No payment.", "提案終了。消費なし。")}</p>
      ) : (
        detail
      )}
    </details>
  );
}
