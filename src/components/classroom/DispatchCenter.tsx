import {
  text,
  copy,
  countryName,
  costText,
  unavailable,
  type Lang,
} from "@/lib/presentation";
import type { State, Country, Command, Proposal } from "@/lib/classroom";
import { crossBloc } from "@/lib/rules";
export default function DispatchCenter({
  state: s,
  country: c,
  lang,
  onSend,
  busy,
  selected,
  read,
  onRead,
}: {
  state: State;
  country?: Country;
  lang: Lang;
  onSend: (c: Command) => void;
  busy: boolean;
  selected?: string;
  read: string[];
  onRead: (id: string) => void;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    statuses = {
      PENDING: copy("Waiting for a reply", "返答待ち"),
      ACCEPTED: copy("Accepted", "承認済み"),
      DECLINED: copy("Declined", "拒否済み"),
      CANCELLED: copy("Cancelled", "取消済み"),
      EXPIRED: copy("Expired at round end", "ラウンド終了で期限切れ"),
    },
    // Newest first, then grouped by what the viewer can do with each one.
    newest = s.proposals.slice().reverse(),
    waiting = (p: Proposal) => p.status === "PENDING",
    incoming = newest.filter((p) => waiting(p) && p.to === c?.name),
    outgoing = newest.filter((p) => waiting(p) && p.from === c?.name),
    pending = newest.filter(waiting),
    settled = newest.filter((p) => !waiting(p)),
    settledNow = settled.filter((p) => p.round === s.round),
    earlier = settled.filter((p) => p.round !== s.round);
  const card = (p: Proposal) => {
    const from = s.countries.find((c) => c.name === p.from)!,
      to = s.countries.find((c) => c.name === p.to)!,
      isIncoming = p.to === c?.name,
      // The viewer's own limits come first, worded as "you"; the other
      // team's are worded about that country by name.
      side = (team: typeof from, other: typeof to) =>
        unavailable(
          s,
          team,
          p.kind,
          lang,
          other,
          team.name === c?.name ? undefined : team.name,
        ),
      reason = isIncoming
        ? side(to, from) || side(from, to)
        : side(from, to) || side(to, from);
    return (
      <article
        className={"dispatch " + (selected === p.id ? "highlight" : "")}
        tabIndex={-1}
        id={"dispatch-" + p.id}
        key={p.id}
      >
        <span className="eyebrow">
          {text(lang, statuses[p.status])}
          {isIncoming && !read.includes("offer:" + p.id)
            ? " · " + L("New", "新着")
            : ""}
        </span>
        <h4>
          {countryName(p.from, lang)} → {countryName(p.to, lang)}
        </h4>
        <p>
          {p.kind === "TRADE"
            ? L("Trade agreement", "貿易の合意")
            : L("Alliance", "同盟")}
        </p>
        <p>{costText(p.kind, from, lang, to)}</p>
        <p>
          {p.kind === "TRADE"
            ? L("Both gain 1 economy.", "双方が経済力1を獲得します。")
            : L(
                "Both gain 1 political power and become allies. Each ally adds 2 battle support, up to a total of 4.",
                "双方が政治力1を獲得し、同盟国になります。同盟1国につき2、最大4の援軍を得られます。",
              )}
        </p>
        {crossBloc(p.from, p.to) && (
          <p>
            {L(
              "Different groups: accepting lowers world tension by 1.",
              "異なるグループ間：承認すると世界の緊張度が1下がります。",
            )}
          </p>
        )}
        {isIncoming && (
          <button onClick={() => onRead("offer:" + p.id)}>
            {read.includes("offer:" + p.id)
              ? L("Read", "確認済み")
              : L("Mark as read", "確認済みにする")}
          </button>
        )}
        {p.status === "PENDING" && isIncoming && (
          <>
            <p className="availability">{reason}</p>
            <div className="controls">
              <button
                className="primary"
                disabled={busy || !!reason}
                onClick={() => {
                  onRead("offer:" + p.id);
                  onSend({ type: "ACCEPT", proposalId: p.id });
                }}
              >
                {L("Accept this agreement", "この合意を承認")}
              </button>
              <button
                disabled={busy || s.phase !== "RUNNING"}
                onClick={() => onSend({ type: "DECLINE", proposalId: p.id })}
              >
                {L("Decline", "拒否する")}
              </button>
            </div>
          </>
        )}
        {p.status === "PENDING" && p.from === c?.name && (
          <button
            disabled={busy || s.phase !== "RUNNING"}
            onClick={() => onSend({ type: "CANCEL", proposalId: p.id })}
          >
            {L("Cancel your proposal", "自分の提案を取り消す")}
          </button>
        )}
      </article>
    );
  };
  return (
    <section className="panel">
      <div className="panel-body">
        <h2>{L("Diplomatic dispatches", "外交の連絡")}</h2>
        <p>
          {L(
            "Talk face to face, then record your agreement here. Read the costs for both teams before accepting.",
            "対面で話し合い、ここで合意を記録します。承認前に双方の消費を確認しましょう。",
          )}
        </p>
        {!s.proposals.length && (
          <p>
            {L(
              "No proposals yet. Offer trade or an alliance from your decision cards.",
              "提案はまだありません。行動カードから貿易や同盟を提案できます。",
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
              <details open={earlier.some((p) => p.id === selected)}>
                <summary>
                  {L("Earlier rounds", "これまでのラウンド")} ({earlier.length})
                </summary>
                {earlier.map(card)}
              </details>
            )}
          </>
        )}
      </div>
    </section>
  );
}
