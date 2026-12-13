import { SymbolIcon } from "./Symbols";
import Image from "next/image";
import { text, copy, type Lang } from "@/lib/presentation";
export default function MissionIntro({
  lang,
  onPractice,
}: {
  lang: Lang;
  onPractice: () => void;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  return (
    <section className="mission panel">
      <Image
        src="/cities/globe.webp"
        alt={L(
          "A globe and treaty on a conference table",
          "会議室の地球儀と条約書",
        )}
        width={960}
        height={640}
        sizes="(max-width: 760px) 100vw, 44vw"
        preload
      />
      <div className="mission-copy">
        <p className="eyebrow">1937 · {L("Your mission", "あなたの任務")}</p>
        <h1>
          {L(
            "Lead your country. Shape the next round.",
            "国を導き、次のラウンドを動かす。",
          )}
        </h1>
        <p>
          {L(
            "You and your teammates lead one country. Talk to other teams, make decisions, and earn victory points.",
            "チームで1つの国を担当します。他のチームと話し合い、行動を決め、勝利点を獲得しましょう。",
          )}
        </p>
        <ol className="mission-steps">
          <li>
            <SymbolIcon id="goal" />{" "}
            {L(
              "Reach your country’s goals for bonus points.",
              "国の目標を達成して追加点を獲得。",
            )}
          </li>
          <li>
            <SymbolIcon id="ALLIANCE" />{" "}
            {L(
              "Talk face to face. Both teams must agree to trade or ally.",
              "対面で交渉。貿易と同盟には双方の合意が必要です。",
            )}
          </li>
          <li>
            <SymbolIcon id="leader" />{" "}
            {L(
              "Choose up to two actions per round. Your leader confirms.",
              "毎ラウンド2行動まで選び、リーダーが確定します。",
            )}
          </li>
          <li>
            <SymbolIcon id="peace" />{" "}
            {L(
              "Win on points. Together, keep tension below 10.",
              "得点で首位を狙い、全員で緊張度を10未満に保とう。",
            )}
          </li>
        </ol>
        <div className="controls">
          <a className="button primary" href="#join-classroom">
            {L("Choose your country", "担当する国を選ぶ")}
          </a>
          <button onClick={onPractice}>
            {L("Try a practice decision", "行動を1つ練習する")}
          </button>
        </div>
      </div>
    </section>
  );
}
