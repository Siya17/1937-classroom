"use client";
import { SymbolIcon } from "./Symbols";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { initialState } from "@/lib/classroom";
import {
  CALM_MAX,
  ORDERS_PER_ROUND,
  RISING_MAX,
  TENSION,
  WAR_RESULT,
  peaceBonus,
} from "@/lib/rules";
import { BLOCS } from "@/lib/board";
import {
  RESOURCE_INFO,
  copy,
  goals,
  text,
  type Lang,
  type Resource,
} from "@/lib/presentation";
import RoundTimeline from "./RoundTimeline";
import TensionMeter from "./TensionMeter";

/** One country per group, to read that group's scoring goals from. */
const EXAMPLE: Record<string, string> = {
  LIBERAL: "UK",
  FASCIST: "Germany",
  COMMUNIST: "USSR",
  NEUTRAL: "Turkey",
};

/**
 * A short slideshow the teacher presents on the projector before the first
 * round. Every number comes from the rule constants, so it cannot drift.
 */
export default function HowToPlay({
  lang,
  onClose,
}: {
  lang: Lang;
  onClose: () => void;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    dialog = useRef<HTMLDialogElement>(null),
    [index, setIndex] = useState(0),
    countries = initialState().countries;
  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  const slides: { title: string; art?: string; body: ReactNode }[] = [
    {
      title: L("Can 1937 go right?", "1937年を正しい方向へ導けるか？"),
      art: "diplomacy",
      body: (
        <>
          <p className="howto-lead">
            {L(
              "Scan the same QR, enter your nickname and pick a country. Practise individually. Decide together and let the first person who joined submit.",
              "同じQRから名前を入力して国を選び、個別に練習します。本番では相談し、最初に参加した人が確定します。",
            )}
          </p>
          <p>
            {L(
              "Most points wins, including ties. The class succeeds if tension never reaches 10. A country can win even if the class fails.",
              "最高得点の国が優勝します（同点優勝あり）。緊張度が一度も10にならなければクラス全体も成功です。全面戦争になっても国の順位は残ります。",
            )}
          </p>
        </>
      ),
    },
    {
      title: L("Resources and goals", "資源と目標"),
      art: "industry",
      body: (
        <>
          <ul className="howto-resources">
            {(["econ", "mil", "pol", "dip", "vp"] as Resource[]).map((r) => (
              <li key={r}>
                <SymbolIcon id={r} />{" "}
                <strong>{text(lang, RESOURCE_INFO[r])}</strong> —{" "}
                {text(lang, RESOURCE_INFO[r].meaning)}
              </li>
            ))}
          </ul>
          <p>
            {L(
              "Each group earns bonus points in a different way, every round:",
              "グループごとに、毎ラウンドの追加点の条件が違います。",
            )}
          </p>
          <ul className="howto-goals">
            {BLOCS.map((b) => {
              const c = countries.find((c) => c.name === EXAMPLE[b.id])!;
              return (
                <li key={b.id}>
                  <strong>{text(lang, copy(b.en, b.ja))}</strong>:{" "}
                  {text(lang, goals(c).primary)}
                </li>
              );
            })}
          </ul>
        </>
      ),
    },
    {
      title: L("How a round works", "ラウンドの流れ"),
      body: <RoundTimeline lang={lang} />,
    },
    {
      title: L("Diplomacy", "外交"),
      art: "trade",
      body: (
        <ul className="howto-points">
          <li>
            {L(
              "Talk face to face first. Then record the deal in the app: one team proposes, the other accepts.",
              "まず対面で話し合い、アプリで記録します。一方が提案し、もう一方が承認します。",
            )}
          </li>
          <li>
            {L(
              "Sending an offer holds 1 of your actions until they answer. You get it back if they decline or you cancel.",
              "提案を送ると、返答まで1行動が確保されます。拒否されるか取り消すと戻ります。",
            )}
          </li>
          <li>
            {L(
              "When accepted, both teams spend 1 action and diplomatic influence. Trade: +1 economy each. Alliance: +1 political power each and help in battle.",
              "承認されると双方が1行動と外交力を消費。貿易は経済力+1ずつ、同盟は政治力+1ずつと戦闘での援軍。",
            )}
          </li>
          <li>
            {L(
              "Occupied countries can still trade.",
              "占領中の国も貿易はできます。",
            )}
          </li>
        </ul>
      ),
    },
    {
      title: L("War, spying and world tension", "戦争・諜報・世界の緊張度"),
      art: "army",
      body: (
        <>
          <ul className="howto-points">
            <li>
              {L(
                `Attack once a round: both sides roll a die and add military strength and allies. Victory gives ${WAR_RESULT.victoryPoints} victory points.`,
                `攻撃は1ラウンドに1回。双方がサイコロを振り、軍事力と同盟の援軍を加えます。勝利で勝利点${WAR_RESULT.victoryPoints}。`,
              )}
            </li>
            <li>
              {L(
                "Sabotage can secretly weaken another country, but caught agents are named in public.",
                "破壊工作は他国をひそかに弱めますが、摘発されると公表されます。",
              )}
            </li>
            <li>
              {L(
                "War and spying raise world tension; trade and alliances between different groups lower it.",
                "戦争と諜報で緊張度が上がり、異なるグループ間の貿易・同盟で下がります。",
              )}
            </li>
          </ul>
          <TensionMeter
            tension={TENSION.start}
            generalWar={false}
            lang={lang}
            large
          />
          <p>
            {L(
              `At the end: tension ${CALM_MAX} or less gives every independent country +${peaceBonus(0, false)}; ${CALM_MAX + 1} to ${RISING_MAX} gives +${peaceBonus(CALM_MAX + 1, false)}; higher gives nothing. At ${TENSION.max}, general war breaks out.`,
              `最後に緊張度が${CALM_MAX}以下なら独立国すべてに+${peaceBonus(0, false)}、${CALM_MAX + 1}~${RISING_MAX}なら+${peaceBonus(CALM_MAX + 1, false)}、それ以上は0。${TENSION.max}で全面戦争。`,
            )}
          </p>
        </>
      ),
    },
    {
      title: L("Scoring", "得点"),
      art: "public",
      body: (
        <ul className="howto-points">
          <li>
            {L(
              `Every round you have ${ORDERS_PER_ROUND} team actions. When the round closes, every country gets 1 point for taking part, plus its goal bonuses.`,
              `毎ラウンドのチームの行動は${ORDERS_PER_ROUND}回。終了時に全員が参加点1と目標の追加点を得ます。`,
            )}
          </li>
          <li>
            {L(
              "Battles and liberating countries add points straight away.",
              "戦闘や解放の得点はその場で加算されます。",
            )}
          </li>
          <li>
            {L(
              "After each round you see your recap: points during the round, at round close, and your total.",
              "各ラウンドの後に、ラウンド中の得点、終了時の得点、合計を確認できます。",
            )}
          </li>
          <li>
            <strong>
              {L(
                "The highest total wins — but did the world go right?",
                "合計が最も多い国の勝ち。でも、世界は正しい方向に進んだでしょうか？",
              )}
            </strong>
          </li>
        </ul>
      ),
    },
  ];
  const slide = slides[index],
    last = index === slides.length - 1;
  return (
    <dialog
      ref={dialog}
      className="howto"
      aria-labelledby="howto-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" && !last) setIndex(index + 1);
        if (e.key === "ArrowLeft" && index > 0) setIndex(index - 1);
      }}
    >
      <div className={"howto-slide" + (slide.art ? " with-art" : "")}>
        {slide.art && (
          <Image
            src={`/art/${slide.art}.webp`}
            alt=""
            width={480}
            height={320}
            priority
          />
        )}
        <div className="howto-copy">
          <p className="eyebrow">
            {L("How to play", "遊び方")} · {index + 1} / {slides.length}
          </p>
          <h2 id="howto-title">{slide.title}</h2>
          {slide.body}
        </div>
      </div>
      <div className="howto-nav">
        <button disabled={index === 0} onClick={() => setIndex(index - 1)}>
          ← {L("Back", "戻る")}
        </button>
        <span className="howto-dots" aria-hidden="true">
          {slides.map((_, i) => (
            <i key={i} className={i === index ? "on" : ""} />
          ))}
        </span>
        {last ? (
          <button className="primary" onClick={onClose}>
            {L("Close", "閉じる")}
          </button>
        ) : (
          <button
            className="primary"
            autoFocus
            onClick={() => setIndex(index + 1)}
          >
            {L("Next", "次へ")} →
          </button>
        )}
      </div>
    </dialog>
  );
}
