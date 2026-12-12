"use client";
import { useState, useEffect, useRef } from "react";
import { createPractice, tryDecision } from "@/lib/practice";
import { text, copy, countryName, type Lang } from "@/lib/presentation";
import type { State } from "@/lib/classroom";
import { Stats } from "./Capital";
import { SymbolIcon } from "./Symbols";
import DecisionResult from "./DecisionResult";

export default function PracticeTutorial({
  country = "UK",
  lang,
  live,
  inline,
  done,
  onFinish,
  onClose,
}: {
  country?: string;
  lang: Lang;
  live?: boolean;
  inline?: boolean;
  done?: boolean;
  onFinish?: () => Promise<void>;
  onClose?: () => void;
}) {
  const L = (en: string, ja: string) =>
      lang === "dual" ? en + "\n" + ja : text(lang, copy(en, ja)),
    dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<State>(),
    [retry, setRetry] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const node = dialog.current,
      trigger = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (node && trigger instanceof HTMLElement)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  const { other: partner, state } = createPractice(country);
  async function mark() {
    setFailed(false);
    try {
      await onFinish?.();
    } catch {
      setFailed(true);
    }
  }
  function choose(trade: boolean) {
    setResult(tryDecision(country, trade));
    setRetry(false);
    void mark();
  }
  const complete = result || (done && !retry);
  const body = (
    <section className="training">
      <div className="controls">
        <strong>
          {countryName(country, lang)} · {L("Solo practice", "個人練習")}
        </strong>
        {onClose && <button onClick={onClose}>{L("Close", "閉じる")}</button>}
      </div>
      <Stats
        country={(result ?? state).countries.find((c) => c.name === country)!}
        lang={lang}
        practice
      />
      {live && (
        <strong>
          {L("The live clock keeps running.", "本番の時間は進みます。")}
        </strong>
      )}
      {complete ? (
        <>
          {result && (
            <DecisionResult
              state={result}
              country={country}
              lang={lang}
              practice
            />
          )}
          <h2>{L("Ready for team play", "本番の準備完了")}</h2>
          <p>
            {L(
              "Two actions per round. Only your leader submits. Practice resets.",
              "練習は本番に影響しません。毎回チームで2回行動できます。相談し、リーダーが確定します。",
            )}
          </p>
          {failed && (
            <button onClick={mark}>
              {L("Retry sending ready status", "練習完了を再送信")}
            </button>
          )}
          <button
            onClick={() => {
              setResult(undefined);
              setRetry(true);
            }}
          >
            {L("Try again", "もう一度試す")}
          </button>
        </>
      ) : (
        <>
          <h2>{L("Try one decision", "行動を1つ試そう")}</h2>
          <p>
            {L(
              "Choose one. Your partner replies instantly.",
              "1つ選ぼう。相手はすぐに返答します。",
            )}
          </p>
          <div className="practice-grid">
            {[false, true].map((trade) => (
              <article key={String(trade)} className="illustrated">
                <div
                  className="engraving"
                  style={{
                    backgroundImage:
                      "url(/cities/" + (trade ? partner : "port") + ".webp)",
                  }}
                />
                <h3>
                  <SymbolIcon id={trade ? "TRADE" : "econ"} />
                  {trade
                    ? L(
                        "Trade with " + countryName(partner, "en"),
                        countryName(partner, "ja") + "と貿易",
                      )
                    : L("Develop", "発展")}
                </h3>
                <strong>
                  {trade
                    ? L("−1 influence each", "双方の外交力 −1")
                    : L("−2 influence", "外交力 −2")}
                </strong>
                <p>
                  {trade
                    ? L(
                        "Both gain 1 economy. Tension 3 → 2.",
                        "双方の経済力が1上昇。緊張度は3から2に低下。",
                      )
                    : L(
                        "Economy +1 or +2. Tension stays at 3.",
                        "経済力が1か2上昇。緊張度は3のまま。",
                      )}
                </p>
                <button className="primary" onClick={() => choose(trade)}>
                  {trade
                    ? L("Accept trade", "貿易に合意")
                    : L("Develop", "発展させる")}
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
  return inline ? (
    body
  ) : (
    <dialog
      aria-label={L("Practice tutorial", "個人練習")}
      className="training-modal"
      ref={dialog}
      onCancel={onClose}
    >
      {body}
    </dialog>
  );
}
