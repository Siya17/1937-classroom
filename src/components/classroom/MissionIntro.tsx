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
        src="/art/diplomacy.webp"
        alt={L(
          "Diplomats discussing an agreement in a historical conference room",
          "歴史的な会議室で合意について話し合う外交官",
        )}
        width={960}
        height={640}
        sizes="(max-width: 760px) 100vw, 44vw"
        preload
      />
      <div className="mission-copy">
        <p className="eyebrow">1937 · {L("Your mission", "あなたの任務")}</p>
        <h1>
          {lang !== "ja" && (
            <span lang="en">Lead your country. Shape the next round.</span>
          )}
          {lang !== "en" && (
            <span className="translation" lang="ja">
              国を導き、次のラウンドを動かす。
            </span>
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
            {L(
              "Read your country’s goals. Different countries earn bonus points in different ways.",
              "国の目標を読む。国によって追加点の条件が異なります。",
            )}
          </li>
          <li>
            {L(
              "Negotiate face to face. Trade and alliances need both teams to agree.",
              "対面で交渉する。貿易と同盟には双方の合意が必要です。",
            )}
          </li>
          <li>
            {L(
              "Choose two actions as a team. Only your leader confirms.",
              "各ラウンドで2行動まで選べます。リーダーが確定します。",
            )}
          </li>
          <li>
            {L(
              "Score the most points for your country. As a class, prevent general war.",
              "自国の勝利点で首位を目指し、クラス全体で全面戦争を防ぎましょう。",
            )}
          </li>
        </ol>
        <div className="controls">
          <a className="button primary" href="#join-classroom">
            {L("Choose your country", "担当する国を選ぶ")}
          </a>
          <button onClick={onPractice}>
            {L("Try the 2-minute practice", "2分間の練習を試す")}
          </button>
        </div>
      </div>
    </section>
  );
}
