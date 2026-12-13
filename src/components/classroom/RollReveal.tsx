"use client";
import { useEffect, useState } from "react";
import { BUILD_RULES } from "@/lib/rules";
import { RESIST_THRESHOLD, SPY_THRESHOLD } from "@/lib/decision";
import type { Event } from "@/lib/classroom";
import { countryName, RESOURCE_INFO, type Lang } from "@/lib/presentation";

export function actionRoll(e: Event) {
  if (!e.draws.length) return false;
  return (
    !!e.battle ||
    e.kind === "SPY_CAUGHT" ||
    (e.command?.type === "ORDER" &&
      (e.command.action === "RESIST" ||
        e.command.action === "SPY" ||
        Object.hasOwn(BUILD_RULES, e.command.action ?? "")))
  );
}

export function RollReveal({
  event: e,
  lang,
  animate = false,
  onClose,
  onReveal,
}: {
  event: Event;
  lang: Lang;
  animate?: boolean;
  onClose?: () => void;
  onReveal?: () => void;
}) {
  const [rolling, setRolling] = useState(animate);
  useEffect(() => {
    if (!rolling) return;
    const handle = setTimeout(
      () => (onReveal ? onReveal() : setRolling(false)),
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 950,
    );
    return () => clearTimeout(handle);
  }, [rolling, onReveal]);
  useEffect(() => {
    if (rolling || !onClose) return;
    const handle = setTimeout(onClose, 5500);
    return () => clearTimeout(handle);
  }, [rolling, onClose]);
  if (!actionRoll(e)) return null;
  const L = (en: string, ja: string) => (lang === "ja" ? ja : en);
  const action = e.command?.action,
    build = BUILD_RULES[action ?? ""],
    battle = e.battle;
  const [first, second] = e.draws;
  let reason: string;
  if (battle) {
    const winner = countryName(
      battle.won ? battle.attacker : battle.defender,
      lang,
    );
    reason =
      countryName(battle.attacker, lang) +
      " " +
      battle.attack +
      " · " +
      countryName(battle.defender, lang) +
      " " +
      battle.defense +
      L(". " + winner + " wins.", "。" + winner + "の勝利。") +
      (battle.attack === battle.defense
        ? L(" Ties favor the defender.", "同点は防衛側の勝利です。")
        : "");
  } else if (build) {
    const change = e.changes?.find((c) => c.country === e.actor);
    const gain = change
      ? change.after[build.gain] - change.before[build.gain]
      : first >= build.threshold
        ? 2
        : 1;
    reason =
      L(
        "Roll " + build.threshold + " or higher for +2. ",
        "" + build.threshold + "以上で＋2。",
      ) +
      RESOURCE_INFO[build.gain][lang] +
      " +" +
      gain;
  } else if (action === "RESIST") {
    reason =
      L(
        "Independence on " + RESIST_THRESHOLD + " or higher. ",
        RESIST_THRESHOLD + "以上で独立。",
      ) +
      (first >= RESIST_THRESHOLD
        ? L("Free again.", "独立しました。")
        : L("Still occupied.", "占領が続きます。"));
  } else {
    const lost = e.changes?.find((c) => c.country === e.command?.target);
    reason =
      L(
        "Success on " + SPY_THRESHOLD + " or higher. ",
        SPY_THRESHOLD + "以上で成功。",
      ) +
      (first < SPY_THRESHOLD
        ? L("Agents caught.", "摘発されました。")
        : lost
          ? L("Sabotage succeeded.", "破壊工作に成功。")
          : L(
              "The chosen resource was empty. No loss.",
              "対象の資源は0。損失なし。",
            ));
  }
  return (
    <div className="roll-reveal" role="status">
      <div className="roll-numbers" aria-hidden="true">
        {(battle ? [first, second] : [first]).map((value, i) => (
          <b
            key={i}
            className={(rolling ? "rolling " : "") + (battle ? "six" : "ten")}
          >
            {rolling ? (
              <span className="die-faces">
                {(battle ? [3, 1, 6, 2, 4, 5] : [8, 1, 6, 2, 9, 3]).map((n) => (
                  <span key={n}>{n}</span>
                ))}
              </span>
            ) : (
              value
            )}
          </b>
        ))}
      </div>
      {rolling ? (
        <>
          <span>
            {battle
              ? L(
                  "Rolling two six-sided dice…",
                  "6面サイコロを2個振っています…",
                )
              : L("Rolling a ten-sided die…", "10面サイコロを振っています…")}
          </span>
          <button onClick={() => (onReveal ? onReveal() : setRolling(false))}>
            {L("Skip", "スキップ")}
          </button>
        </>
      ) : (
        <>
          <span>
            <strong>
              {L("Roll", "出目")} {battle ? first + " / " + second : first}
            </strong>{" "}
            · {reason}
          </span>
          {onClose && <button onClick={onClose}>{L("Close", "閉じる")}</button>}
        </>
      )}
    </div>
  );
}
