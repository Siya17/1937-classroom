"use client";
import { useState } from "react";
import { development, fixedGains, specialCode } from "@/lib/decision";
import { RESOURCE_CAP } from "@/lib/gameEngine";
import type { Country } from "@/lib/classroom";
import {
  RESOURCE_INFO,
  costs,
  copy,
  text,
  type Lang,
  type Resource,
} from "@/lib/presentation";
import { ItemValue, type Metric } from "./Symbols";

export function ValueLine({
  id,
  lang,
  start,
  end,
  high,
}: {
  id: Metric;
  lang: Lang;
  start: number;
  end: number;
  high?: number;
}) {
  return (
    <ItemValue display="label" id={id} lang={lang} change={end - start}>
      <b>
        {start} → {end}
        {high !== undefined &&
          high !== end &&
          (lang === "ja" ? " または " : " or ")}
        {high !== undefined && high !== end ? high : null}
      </b>
    </ItemValue>
  );
}

export function DevelopmentOdds({
  country,
  action,
  lang,
}: {
  country: Country;
  action: string;
  lang: Lang;
}) {
  const build = development(country, action);
  if (!build) return null;
  const { high, low, chance } = build;
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  if (high === low)
    return (
      <span className="known-gain">
        {high ? L("Guaranteed +1", "確実に＋1") : L("No gain", "増加なし")} ·{" "}
        {L("Limit", "上限")} {RESOURCE_CAP}
      </span>
    );
  return (
    <span className="gain-chances">
      <span className="chance-title">
        {RESOURCE_INFO[build.gain][lang]} ·{" "}
        {L("Chance of each gain", "増加量と確率")}
      </span>
      <span>
        <b>{chance}%</b> +{high}
      </span>
      <span className="chance-track" aria-hidden="true">
        <span style={{ width: chance + "%" }} />
      </span>
      <span>
        <b>{100 - chance}%</b> +{low}
      </span>
    </span>
  );
}

/** Costs always precede gains. Both practice and the live review use this preview. */
export function UpgradePreview({
  country: c,
  action,
  lang,
}: {
  country: Country;
  action: string;
  lang: Lang;
}) {
  const rule = development(c, action),
    fixed = fixedGains(c, action);
  return (
    <div className="decision-values">
      {Object.entries(costs(action, c)).map(([id, n]) => {
        const r = id as Resource;
        return n > c[r] ? (
          <ItemValue key={r} display="label" id={r} lang={lang} change={-n}>
            <b>−{n}</b>
          </ItemValue>
        ) : (
          <ValueLine key={r} id={r} lang={lang} start={c[r]} end={c[r] - n} />
        );
      })}
      {rule && (
        <ValueLine
          id={rule.gain}
          lang={lang}
          start={c[rule.gain]}
          end={c[rule.gain] + rule.low}
          high={c[rule.gain] + rule.high}
        />
      )}
      {fixed?.map(({ resource, amount }) => (
        <ValueLine
          key={resource}
          id={resource}
          lang={lang}
          start={c[resource]}
          end={c[resource] + amount}
        />
      ))}
      {fixed && (
        <strong>{lang === "ja" ? "確定した効果" : "Guaranteed effect"}</strong>
      )}
      {action === "SPECIAL" && specialCode(c) === "CZE_FORTIFY" && (
        <span>
          {lang === "ja"
            ? "次のラウンド終了まで防衛力＋2"
            : "Also adds 2 defence through next round."}
        </span>
      )}
    </div>
  );
}

export function NoGainWarning({
  lang,
  disabled,
  confirm,
}: {
  lang: Lang;
  disabled: boolean;
  confirm: () => void;
}) {
  const [review, setReview] = useState(false);
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  return (
    <div className="no-benefit">
      <strong>
        {L("This action gives no benefit", "この行動には効果がありません")}
      </strong>
      <p>
        {L(
          "The costs above still apply. No resources will increase.",
          "表示された費用は消費されますが、資源は増えません。",
        )}
      </p>
      {review ? (
        <div className="controls">
          <button disabled={disabled} onClick={() => setReview(false)}>
            {L("Go back", "戻る")}
          </button>
          <button disabled={disabled} className="primary" onClick={confirm}>
            {L("Spend anyway", "それでも実行")}
          </button>
        </div>
      ) : (
        <button disabled={disabled} onClick={() => setReview(true)}>
          {L("Review cost", "費用を確認")}
        </button>
      )}
    </div>
  );
}
