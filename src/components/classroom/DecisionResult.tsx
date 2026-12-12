import { SymbolIcon, verbs } from "./Symbols";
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
  const goal = goals({ name: country });
  const detail = (
    <div>
      <strong>
        {practice
          ? L("Practice result", "練習結果")
          : L("Latest result", "直近の結果")}
      </strong>
      <h3>{name}</h3>
      {won.map((m) => (
        <strong key={m.medal}>
          {L("Medal earned", "メダル獲得")} ·{" "}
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
        <>
          <div className="delta-row">
            {net &&
              (["econ", "dip", "mil", "pol", "vp"] as const).map(
                (r) =>
                  (net.before[r] !== net.after[r] ||
                    (practice && (r === "econ" || r === "dip"))) && (
                    <span key={r}>
                      {text(lang, RESOURCE_INFO[r])}
                      <b>
                        {net.before[r]} → {net.after[r]}
                      </b>
                    </span>
                  ),
              )}
            {(tension || practice) && (
              <span>
                {L("World tension", "世界の緊張度")}
                <b>
                  {e.tension?.before ?? s.tension} →{" "}
                  {e.tension?.after ?? s.tension}
                </b>
              </span>
            )}
          </div>
          {estimate && net && (
            <>
              <p>
                {text(lang, RESOURCE_INFO[goal.resource])}{" "}
                {net.after[goal.resource]} / {goal.target} ·{" "}
                {L("Round estimate", "予想点")}{" "}
                <b>
                  {estimate[0]} → {estimate[1]}
                </b>
              </p>
              <p>
                {estimate[1] > estimate[0]
                  ? L(
                      "Keep this position until scoring to gain " +
                        (estimate[1] - estimate[0]) +
                        " more.",
                      "得点計算までこの状態を保てば" +
                        (estimate[1] - estimate[0]) +
                        "点増えます。",
                    )
                  : estimate[1] < estimate[0]
                    ? L(
                        "Your estimated round score fell. Check your goal before the next move.",
                        "予想点が下がりました。次の行動前に目標を確認しましょう。",
                      )
                    : L(
                        "Your estimated round score stayed the same.",
                        "今回の予想点は変わりません。",
                      )}
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
  if (practice || !miniatures)
    return (
      <section className="decision-result" role="status" key={e.sequence}>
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
    <details key={e.sequence} className="decision-result result-strip">
      <summary>
        <span role="status">
          {e.round !== s.round && (
            <small>
              {L("Round", "回")} {e.round} ·{" "}
            </small>
          )}
          <b>
            {label}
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
                  <span className="em-sr">{text(lang, RESOURCE_INFO[r])}</span>
                  {delta > 0 ? "+" : ""}
                  {delta}
                </span>
              ) : null;
            })}
          {e.tension && (
            <span>
              <SymbolIcon id="tension" />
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
