"use client";
import { useEffect, useRef, useState } from "react";
import {
  createPractice,
  practiceBuild,
  practiceOffer,
  practiceAccept,
  practiceFinish,
  newEvents,
} from "@/lib/practice";
import { getNotices, type Notice } from "@/lib/notifications";
import { describeOutcome } from "@/lib/outcome";
import { ORDERS_PER_ROUND } from "@/lib/rules";
import {
  RESOURCE_INFO,
  goals,
  text,
  copy,
  countryName,
  type Lang,
} from "@/lib/presentation";
import ResourceDisplay from "./ResourceDisplay";
import RoundTimeline from "./RoundTimeline";
import ActionReview from "./ActionReview";
import DispatchCenter from "./DispatchCenter";
import RoundRecap from "./RoundRecap";
import { NoticeCard } from "./AlertCenter";

const STEPS = 6;

/**
 * A two-minute rehearsal of one round on a private copy of the game. It uses
 * the same review panel, offer card, diplomacy list and round recap as the
 * real screen, so nothing looks new when the first round starts.
 */
export default function PracticeTutorial({
  lang,
  country = "UK",
  live = false,
  onClose,
}: {
  lang: Lang;
  country?: string;
  live?: boolean;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null;
    const dialog = panel.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  const [demo, setDemo] = useState(() => createPractice(country)),
    [step, setStep] = useState(0),
    [result, setResult] = useState<Notice | null>(null),
    [hint, setHint] = useState("");
  const c = demo.state.countries.find((c) => c.name === demo.name)!,
    goal = goals(c),
    L = (en: string, ja: string) => text(lang, copy(en, ja)),
    offer = getNotices(demo.state, demo.name, lang).find(
      (n) => n.kind === "offer",
    ),
    score = demo.state.summaries[0]?.scores[c.name];
  const next = () => {
    setHint("");
    setStep((n) => n + 1);
    // Keep the new step in view on a phone.
    panel.current?.scrollTo?.({ top: 0 });
  };
  return (
    <dialog
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      ref={panel}
      className="practice-panel panel"
      aria-label={L("Practice tutorial", "練習チュートリアル")}
    >
      <div className="panel-body">
        <div className="section-heading">
          <span className="eyebrow">
            {L("Practice only · about 2 minutes", "練習専用・約2分")}
          </span>
          <button onClick={onClose}>
            {L("Close practice", "練習を閉じる")}
          </button>
        </div>
        <p className="notice">
          {L(
            "This practice never changes your real country or spends your real actions.",
            "この練習で実際の国の資源や行動を消費することはありません。",
          )}
          {live &&
            " " +
              L(
                "Your classroom timer keeps running.",
                "教室のタイマーは進み続けます。",
              )}
        </p>
        <ol
          className="practice-steps"
          aria-label={L(
            `Step ${step + 1} of ${STEPS}`,
            `ステップ ${step + 1} / ${STEPS}`,
          )}
        >
          {Array.from({ length: STEPS }, (_, i) => (
            <li
              key={i}
              className={i < step ? "done" : i === step ? "current" : ""}
              aria-current={i === step ? "step" : undefined}
            />
          ))}
        </ol>
        <p>
          {L("Step", "ステップ")} {step + 1} / {STEPS} ·{" "}
          {countryName(c.name, lang)}
        </p>
        <ResourceDisplay country={c} lang={lang} />

        {step === 0 && (
          <>
            <h2>{L("1. Find your country’s goal", "1. 国の目標を見つける")}</h2>
            <p className="practice-goal">{text(lang, goal.primary)}</p>
            <label className="goal-progress">
              {text(lang, RESOURCE_INFO[goal.resource])}: {c[goal.resource]} /{" "}
              {goal.target}
              <progress
                value={Math.min(c[goal.resource], goal.target)}
                max={goal.target}
              />
            </label>
            <p>
              {L(
                "Resources help you reach that goal. Victory points are your score, and every team also gets 1 point each round just for taking part.",
                "資源は目標の達成に役立ちます。勝利点がゲームの得点で、どのチームも毎ラウンド参加するだけで1点を獲得します。",
              )}
            </p>
            <button className="primary" onClick={next}>
              {L("Continue practice", "練習を続ける")}
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <h2>{L("2. How a round works", "2. ラウンドの流れ")}</h2>
            <RoundTimeline lang={lang} />
            <p>
              {L(
                `Your team shares ${ORDERS_PER_ROUND} actions each round. Talk with your team first, then choose together.`,
                `チームは毎ラウンド${ORDERS_PER_ROUND}回の行動を共有します。まず話し合ってから一緒に選びましょう。`,
              )}
            </p>
            <button className="primary" onClick={next}>
              {L("Continue practice", "練習を続ける")}
            </button>
          </>
        )}

        {step === 2 && (
          <>
            <h2>
              {L("3. Make one development decision", "3. 発展の行動を1つ選ぶ")}
            </h2>
            {!result ? (
              <>
                <p>
                  {L(
                    "This is the same review you will see in the game: what it costs, what it can gain, and whether you can afford it. In this practice the dice are set so the attempt succeeds.",
                    "本番と同じ確認画面です。費用、得られるもの、実行できるかを確認できます。練習ではサイコロが成功するよう設定されています。",
                  )}
                </p>
                <ActionReview
                  state={demo.state}
                  country={c}
                  lang={lang}
                  action={goal.practice}
                  target=""
                  onTarget={() => {}}
                  busy={false}
                  practice
                  onSend={(cmd) => {
                    const before = demo.state,
                      after = practiceBuild(before, demo.name),
                      outcome = describeOutcome(
                        { ...cmd, round: 1 },
                        newEvents(before, after),
                        demo.name,
                        lang,
                      );
                    setDemo({ ...demo, state: after });
                    setResult({
                      id: "practice-result",
                      kind: "result",
                      tone: outcome.tone,
                      icon: outcome.icon,
                      spotlight: false,
                      title: outcome.title,
                      headline: outcome.headline,
                      message: "",
                      lines: outcome.lines,
                    });
                  }}
                />
              </>
            ) : (
              <>
                <p>
                  {L(
                    "After every decision a result card like this pops up in the middle of your screen. Tap “Got it” to close it.",
                    "行動のたびに、このような結果カードが画面の中央に表示されます。「了解」で閉じます。",
                  )}
                </p>
                <NoticeCard notice={result} lang={lang} />
                <button
                  className="primary"
                  onClick={() => {
                    setDemo({
                      ...demo,
                      state: practiceOffer(demo.state, demo.name, demo.other),
                    });
                    next();
                  }}
                >
                  {L("Continue practice", "練習を続ける")}
                </button>
              </>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <h2>{L("4. An offer has arrived", "4. 提案が届きました")}</h2>
            <p>
              {L(
                "Offers from other teams appear as a card in the corner of your screen. It stays until you open or dismiss it.",
                "他チームからの提案は画面の隅にカードで表示されます。開くか閉じるまで残ります。",
              )}
            </p>
            {offer && <NoticeCard notice={offer} lang={lang} />}
            <p>
              {L(
                `In class, ${countryName(demo.other, "en")}'s team would come and talk to you first. Agree face to face, then record it in the app.`,
                `授業では、まず${countryName(demo.other, "ja")}のチームが直接話しに来ます。対面で合意してから、アプリで記録します。`,
              )}
            </p>
            <button className="primary" onClick={next}>
              {L("Review practice offer", "練習の提案を確認")}
            </button>
          </>
        )}

        {step === 4 && (
          <>
            <h2>{L("5. Read before you accept", "5. 承認する前に確認")}</h2>
            <p>
              {L(
                `Accepting spends 1 action and 1 diplomatic influence on each side, and both countries gain 1 economy. ${countryName(demo.other, "en")}'s offer has held one of their actions since they sent it.`,
                `承認すると双方が1行動と外交力1を消費し、両国とも経済力1を獲得します。${countryName(demo.other, "ja")}は提案を送った時から1行動を確保しています。`,
              )}
            </p>
            <DispatchCenter
              state={demo.state}
              country={c}
              lang={lang}
              busy={false}
              read={[]}
              onRead={() => {}}
              onSend={(cmd) => {
                if (cmd.type !== "ACCEPT") {
                  setHint(
                    L(
                      "In the real game you could decline. For this practice, accept the offer to see how the round ends.",
                      "本番では断ることもできます。この練習では、ラウンドの終わりを見るために承認してください。",
                    ),
                  );
                  return;
                }
                setDemo({
                  ...demo,
                  state: practiceFinish(practiceAccept(demo.state, demo.name)),
                });
                next();
                try {
                  localStorage.setItem("practice-v2-complete", "yes");
                } catch {}
              }}
            />
            {hint && <p className="availability">{hint}</p>}
          </>
        )}

        {step === 5 && (
          <>
            <h2>{L("6. Review the round", "6. ラウンドを振り返る")}</h2>
            <p>
              {L(
                "Your team used both actions: one development decision and one accepted agreement. When the timer ends, the round closes and every team is scored.",
                "発展の行動と貿易の承認で、チームの2行動を使用しました。タイマーが終わるとラウンドが終了し、全チームが採点されます。",
              )}
            </p>
            <p className="score-line">
              {L("Practice round score:", "練習ラウンドの得点：")}{" "}
              <strong>
                {score}{" "}
                {L(score === 1 ? "victory point" : "victory points", "勝利点")}
              </strong>
            </p>
            <RoundRecap
              state={demo.state}
              country={demo.name}
              lang={lang}
              practice
            />
            <p>
              {L(
                "In the real game, your teacher starts the next round after a short discussion. Each round also begins with a world event that can change your resources.",
                "本番では短い振り返りの後に教員が次のラウンドを始めます。各ラウンドは資源を変える世界の出来事から始まります。",
              )}
            </p>
            <button className="primary" onClick={onClose}>
              {L("Finish practice", "練習を終了")}
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
