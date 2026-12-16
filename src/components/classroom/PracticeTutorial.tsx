"use client";
import { RollReveal, actionRoll } from "./RollReveal";
import { moveFamily, MoveArt } from "./MoveCard";
import { useState, useEffect, useRef, useCallback } from "react";
import { createPractice, tryDecision } from "@/lib/practice";
import {
  ACTIONS,
  text,
  copy,
  countryName,
  type Lang,
} from "@/lib/presentation";
import type { State } from "@/lib/classroom";
import { DevelopmentOdds, UpgradePreview, ValueLine } from "./DecisionPreview";
import { TRADE_COST, TENSION } from "@/lib/rules";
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
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    dialog = useRef<HTMLDialogElement>(null);
  const [revealing, setRevealing] = useState(false);
  const finishReveal = useCallback(() => setRevealing(false), []);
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
  const me = state.countries.find((c) => c.name === country)!;
  async function mark() {
    setFailed(false);
    try {
      await onFinish?.();
    } catch {
      setFailed(true);
    }
  }
  function choose(trade: boolean) {
    const decision = tryDecision(country, trade);
    setResult(decision);
    setRevealing(
      decision.events.some(actionRoll) &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    dialog.current?.scrollTo({ top: 0 });
    setRetry(false);
    void mark();
  }
  const visible = result && !revealing ? result : state;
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
        country={visible.countries.find((c) => c.name === country)!}
        lang={lang}
        tensionValue={visible.tension}
      />
      {live && (
        <strong>
          {L("The live clock keeps running.", "本番の時間は進みます。")}
        </strong>
      )}
      {revealing && result ? (
        <RollReveal
          event={result.events.at(-1)!}
          lang={lang}
          animate
          onReveal={finishReveal}
        />
      ) : complete ? (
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
          <h2>{L("Choose one action", "行動を1つ選ぼう")}</h2>

          <div className="practice-grid">
            {[false, true].map((trade) => (
              <article
                key={String(trade)}
                className="illustrated"
                data-move={moveFamily[trade ? "TRADE" : "BUILD_ECON"]}
              >
                <MoveArt
                  action={ACTIONS.find(
                    (a) => a.id === (trade ? "TRADE" : "BUILD_ECON"),
                  )!}
                  country={me}
                  round={state.round}
                />
                <div className="practice-effects">
                  <strong className="payer">
                    {trade
                      ? L("Each team", "両チーム")
                      : L("Your team", "自国")}{" "}
                    · {L("1 action", "1行動")}
                  </strong>
                  <h3>
                    <SymbolIcon id={trade ? "TRADE" : "econ"} />
                    {trade
                      ? L(
                          "Trade with " + countryName(partner, "en"),
                          countryName(partner, "ja") + "と貿易",
                        )
                      : L("Develop", "発展")}
                  </h3>
                  {trade ? (
                    <div className="decision-values">
                      <ValueLine
                        id="dip"
                        lang={lang}
                        start={me.dip}
                        end={me.dip - TRADE_COST}
                      />
                      <ValueLine
                        id="econ"
                        lang={lang}
                        start={me.econ}
                        end={me.econ + 1}
                      />
                    </div>
                  ) : (
                    <UpgradePreview
                      country={me}
                      action="BUILD_ECON"
                      lang={lang}
                    />
                  )}
                  <div className="decision-values">
                    <ValueLine
                      id="tension"
                      lang={lang}
                      start={state.tension}
                      end={
                        state.tension + (trade ? TENSION.tradeAcrossGroups : 0)
                      }
                    />
                  </div>
                  {trade ? (
                    <div className="trade-info">
                      <strong>{L("Guaranteed", "確定")}</strong>{" "}
                      {L(
                        "Each spends 1 influence and gains 1 economy.",
                        "双方が外交力を1消費し、経済力を1獲得します。",
                      )}
                    </div>
                  ) : (
                    <DevelopmentOdds
                      country={me}
                      action="BUILD_ECON"
                      lang={lang}
                    />
                  )}
                </div>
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
