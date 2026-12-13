import { emptyTrade } from "@/lib/decision";
import { NoGainWarning } from "./DecisionPreview";
import { moveFamily } from "./MoveCard";
import { SymbolIcon } from "./Symbols";
import {
  text,
  copy,
  countryName,
  friendlyError,
  type Lang,
} from "@/lib/presentation";
import {
  treatyAcceptanceError,
  type State,
  type Country,
  type Command,
  type Proposal,
} from "@/lib/classroom";
import { useState } from "react";
import TreatyPreview from "./TreatyPreview";
export default function DispatchCenter({
  state: s,
  country: c,
  lang,
  onSend,
  onPropose,
  busy,
  selected,
  viewer = false,
  read,
  onRead,
}: {
  state: State;
  country?: Country;
  lang: Lang;
  onSend: (c: Command) => void;
  /** Opens the proposal form; absent when the viewer cannot propose now. */
  onPropose?: (kind: "TRADE" | "ALLIANCE") => void;
  busy: boolean;
  selected?: string;
  viewer?: boolean;
  read: string[];
  onRead: (id: string) => void;
}) {
  const [history, setHistory] = useState(false);
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    statuses = {
      PENDING: copy("Waiting for a reply", "返答待ち"),
      ACCEPTED: copy("Accepted", "承認済み"),
      DECLINED: copy("Declined", "拒否済み"),
      CANCELLED: copy("Cancelled", "取消済み"),
      EXPIRED: copy("Expired · no cost", "期限切れ・消費なし"),
    },
    // Newest first, then grouped by what the viewer can do with each one.
    newest = s.proposals.slice().reverse(),
    waiting = (p: Proposal) => p.status === "PENDING",
    incoming = s.proposals.filter((p) => waiting(p) && p.to === c?.name),
    outgoing = newest.filter((p) => waiting(p) && p.from === c?.name),
    pending = newest.filter(waiting),
    settled = newest.filter((p) => !waiting(p)),
    settledNow = settled.filter((p) => p.round === s.round),
    earlier = settled.filter((p) => p.round !== s.round);
  const card = (p: Proposal) => {
    const from = s.countries.find((c) => c.name === p.from)!,
      to = s.countries.find((c) => c.name === p.to)!,
      isIncoming = p.to === c?.name,
      // Checks both teams and names the one that is short.
      problem =
        p.status === "PENDING" && isIncoming
          ? treatyAcceptanceError(s, from, to, p.kind)
          : null,
      reason = problem ? friendlyError(problem, lang) : "";
    if (!waiting(p))
      return (
        <article
          tabIndex={-1}
          id={"dispatch-" + p.id}
          key={p.id}
          className="settled"
          data-move={moveFamily[p.kind]}
        >
          <SymbolIcon id={p.kind} /> {countryName(p.from, lang)} →{" "}
          {countryName(p.to, lang)} ·{" "}
          {p.kind === "TRADE" ? L("Trade", "貿易") : L("Alliance", "同盟")} ·{" "}
          {p.endedByOccupation
            ? L("Ended by occupation", "占領により終了")
            : text(lang, statuses[p.status])}
        </article>
      );

    return (
      <article
        data-move={moveFamily[p.kind]}
        className={
          "dispatch move-panel " + (selected === p.id ? "highlight" : "")
        }
        tabIndex={-1}
        id={"dispatch-" + p.id}
        key={p.id}
      >
        <span className="eyebrow">
          {p.status === "CANCELLED" && p.endedByOccupation
            ? L(
                `Ended: ${countryName(p.endedByOccupation, "en")} was occupied`,
                `${countryName(p.endedByOccupation, "ja")}の占領により終了`,
              )
            : text(lang, statuses[p.status])}
          {isIncoming && !read.includes("offer:" + p.id)
            ? " · " + L("New", "新着")
            : ""}
        </span>
        <h4>
          <SymbolIcon id={p.kind} />{" "}
          {p.kind === "TRADE" ? L("Trade", "貿易") : L("Alliance", "同盟")} ·{" "}
          {countryName(p.from, lang)} → {countryName(p.to, lang)}
        </h4>
        <TreatyPreview
          state={s}
          from={from}
          to={to}
          kind={p.kind}
          lang={lang}
        />
        {isIncoming && (
          <button onClick={() => onRead("offer:" + p.id)}>
            {read.includes("offer:" + p.id)
              ? L("Read", "確認済み")
              : L("Mark as read", "確認済みにする")}
          </button>
        )}
        {!viewer && isIncoming && (
          <>
            {reason && <p className="availability">{reason}</p>}
            <div className="controls">
              {!reason && p.kind === "TRADE" && emptyTrade(s, from, to) ? (
                <NoGainWarning
                  lang={lang}
                  disabled={busy}
                  confirm={() => {
                    onRead("offer:" + p.id);
                    onSend({
                      type: "ACCEPT",
                      proposalId: p.id,
                      confirmNoGain: true,
                    });
                  }}
                />
              ) : (
                <button
                  className="primary"
                  aria-label={L("Accept this agreement", "この合意を承認")}
                  disabled={busy || !!reason}
                  onClick={() => {
                    onRead("offer:" + p.id);
                    onSend({ type: "ACCEPT", proposalId: p.id });
                  }}
                >
                  {L("Accept", "承認")}
                </button>
              )}
              <button
                disabled={busy || s.phase !== "RUNNING"}
                onClick={() => onSend({ type: "DECLINE", proposalId: p.id })}
              >
                {L("Decline", "拒否する")}
              </button>
            </div>
          </>
        )}
        {!viewer && p.from === c?.name && (
          <>
            <p className="hint">
              {L(
                `This offer holds 1 of your team actions until ${countryName(p.to, "en")} answers. Cancel it to get the action back.`,
                `${countryName(p.to, "ja")}が返答するまで、この提案はチームの1行動を確保しています。取り消すと行動が戻ります。`,
              )}
            </p>
            <button
              disabled={busy || s.phase !== "RUNNING"}
              onClick={() => onSend({ type: "CANCEL", proposalId: p.id })}
            >
              {L("Cancel your proposal", "自分の提案を取り消す")}
            </button>
          </>
        )}
      </article>
    );
  };
  return (
    <section className="panel">
      <div className="panel-body">
        <h2>
          <SymbolIcon id="offers" /> {L("Diplomatic dispatches", "外交の連絡")}
        </h2>
        <p>
          {L(
            "Check both teams’ costs before accepting.",
            "対面で話し合い、ここで合意を記録します。承認前に双方の消費を確認しましょう。",
          )}
        </p>
        {onPropose && c && (
          <div className="controls propose-shortcuts">
            <button
              className="move-shortcut"
              data-move={moveFamily.TRADE}
              onClick={() => onPropose("TRADE")}
            >
              <SymbolIcon id="TRADE" /> {L("Propose a trade", "貿易を提案")}
            </button>
            {!c.master && (
              <button
                className="move-shortcut"
                data-move={moveFamily.ALLIANCE}
                onClick={() => onPropose("ALLIANCE")}
              >
                <SymbolIcon id="ALLIANCE" />{" "}
                {L("Propose an alliance", "同盟を提案")}
              </button>
            )}
          </div>
        )}
        {!s.proposals.length && (
          <p>
            {L(
              "No proposals yet. Offer a trade or an alliance with the buttons above, or from your decision cards.",
              "提案はまだありません。上のボタンか行動カードから貿易や同盟を提案できます。",
            )}
          </p>
        )}
        {s.proposals.length > 0 && (
          <>
            {c ? (
              <>
                <h3>{L("Waiting for your reply", "あなたの返答待ち")}</h3>
                {incoming.length ? (
                  incoming.map(card)
                ) : (
                  <p>
                    {L(
                      "Nothing is waiting for your reply.",
                      "返答待ちの提案はありません。",
                    )}
                  </p>
                )}
                <h3>{L("Your offers", "あなたの提案")}</h3>
                {outgoing.length ? (
                  outgoing.map(card)
                ) : (
                  <p>
                    {L(
                      "You have no offers waiting for a reply.",
                      "返答待ちの自分の提案はありません。",
                    )}
                  </p>
                )}
              </>
            ) : (
              pending.length > 0 && (
                <>
                  <h3>{L("All pending proposals", "返答待ちの提案すべて")}</h3>
                  {pending.map(card)}
                </>
              )
            )}
            {settledNow.length > 0 && (
              <>
                <h3>{L("Settled this round", "今ラウンドの結果")}</h3>
                {settledNow.map(card)}
              </>
            )}
            {earlier.length > 0 && (
              <details
                onToggle={(e) => setHistory(e.currentTarget.open)}
                open={history || earlier.some((p) => p.id === selected)}
              >
                <summary>
                  {L("Earlier rounds", "これまでのラウンド")} ({earlier.length})
                </summary>
                {(history || earlier.some((p) => p.id === selected)) &&
                  earlier.map(card)}
              </details>
            )}
          </>
        )}
      </div>
    </section>
  );
}
