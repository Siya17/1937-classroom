import { SymbolIcon } from "./Symbols";
import { ORDERS_PER_ROUND } from "@/lib/rules";
import { copy, text, type Lang } from "@/lib/presentation";

/** How one round runs, in five steps. Used by the practice, help and How to play. */
export default function RoundTimeline({ lang }: { lang: Lang }) {
  const steps = [
    {
      icon: "world",
      title: copy("World event", "世界の出来事"),
      body: copy(
        "When the round starts, a random event changes some countries' resources.",
        "ラウンドの開始時に、ランダムな出来事が一部の国の資源を変えます。",
      ),
    },
    {
      icon: "offers",
      title: copy("Talk", "話し合う"),
      body: copy(
        "Negotiate face to face with other teams: trades, alliances, threats.",
        "他のチームと対面で交渉します。貿易、同盟、駆け引き。",
      ),
    },
    {
      icon: "leader",
      title: copy("Decide", "決める"),
      body: copy(
        `Your leader submits up to ${ORDERS_PER_ROUND} team actions. An offer you send holds one until it is answered.`,
        `リーダーが行動を確定します。最大${ORDERS_PER_ROUND}回。送った提案は返答まで1行動を確保します。`,
      ),
    },
    {
      icon: "timer",
      title: copy("Round closes", "ラウンド終了"),
      body: copy(
        "Every country scores: 1 point for taking part, plus bonuses for reaching its goals.",
        "全員が採点されます。参加点1に、目標を達成した分の追加点。",
      ),
    },
    {
      icon: "vp",
      title: copy("Results", "結果"),
      body: copy(
        "Check your points and the world tension. Watch for the next countdown.",
        "得点と世界の緊張度を確認し、次のカウントダウンを見ましょう。",
      ),
    },
  ] as const;
  return (
    <ol
      className="round-timeline"
      aria-label={text(lang, copy("How a round works", "ラウンドの流れ"))}
    >
      {steps.map((step, i) => (
        <li key={i}>
          <span className="timeline-icon" aria-hidden="true">
            <SymbolIcon id={step.icon} />
          </span>
          <strong>{text(lang, step.title)}</strong>
          <span>{text(lang, step.body)}</span>
        </li>
      ))}
    </ol>
  );
}
