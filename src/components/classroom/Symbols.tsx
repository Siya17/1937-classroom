"use client";
import { useState, type ReactNode } from "react";
import { atlas } from "@/lib/empire";
import {
  RESOURCE_INFO,
  copy,
  text,
  type Lang,
  type ActionId,
} from "@/lib/presentation";

export const verbs: Record<ActionId, ReturnType<typeof copy>> = {
  BUILD_ECON: copy("Develop", "発展"),
  BUILD_MIL: copy("Strengthen", "増強"),
  BUILD_POL: copy("Rally", "結集"),
  BUILD_DIP: copy("Negotiate", "外交"),
  TRADE: copy("Trade", "貿易"),
  ALLIANCE: copy("Ally", "同盟"),
  BREAK: copy("Leave", "脱退"),
  SPY: copy("Spy", "工作"),
  WAR: copy("Attack", "攻撃"),
  SPECIAL: copy("Special", "特技"),
  REBUILD: copy("Rebuild", "復興"),
  RESIST: copy("Resist", "抵抗"),
};
// Each sheet has three columns and two rows, in reading order.
const sheets = {
  resources: ["econ", "dip", "tension", "mil", "pol", "vp"],
  actions: ["TRADE", "ALLIANCE", "BREAK", "SPY", "WAR", "SPECIAL"],
  tools: ["REBUILD", "RESIST", "map", "medal", "offers", "lock"],
  guide: ["help", "leader", "timer", "peace", "world", "goal"],
} as const;
type Item = (typeof sheets)[keyof typeof sheets][number];
const builds = {
  BUILD_ECON: "econ",
  BUILD_MIL: "mil",
  BUILD_POL: "pol",
  BUILD_DIP: "dip",
} as const;
export type SymbolId = Item | keyof typeof builds;
const sprites = Object.fromEntries(
  Object.entries(sheets).flatMap(([sheet, items]) =>
    items.map((id, index) => [
      id,
      {
        backgroundImage: `url(/cities/${sheet}.webp)`,
        backgroundPosition: `${(index % 3) * 50}% ${index < 3 ? 0 : 100}%`,
      },
    ]),
  ),
);

export function SymbolIcon({ id }: { id: SymbolId }) {
  const item = id in builds ? builds[id as keyof typeof builds] : id;
  return (
    <i
      aria-hidden="true"
      className={`em-icon item-${item}`}
      style={sprites[item]}
    />
  );
}

export const metricInfo = {
  ...RESOURCE_INFO,
  tension: {
    ...copy("World tension", "世界の緊張度"),
    meaning: copy("At 10, general war begins.", "10で全面戦争が始まります。"),
  },
};
export type Metric = keyof typeof metricInfo;
/** Lower world tension is beneficial. All other metrics reward an increase. */
export function changeTone(id: Metric, change: number) {
  const direction = id === "tension" ? -change : change;
  return direction > 0 ? "gain" : direction < 0 ? "loss" : "same";
}
export function ResourceItem({ id }: { id: Metric }) {
  return (
    <i
      className={"resource-item item-" + id}
      style={sprites[id]}
      aria-hidden="true"
    />
  );
}

/** Compact values reveal their translated name on tap, including on touch screens. */
export function ItemValue({
  id,
  lang,
  children,
  change,
  display = "toggle",
}: {
  id: Metric;
  lang: Lang;
  children?: ReactNode;
  change?: number;
  display?: "toggle" | "label" | "icon";
}) {
  const [shown, setShown] = useState(false);
  const name = text(lang, metricInfo[id]);
  const tone = change === undefined ? undefined : changeTone(id, change);
  const value = (
    <>
      <SymbolIcon id={id} />
      <span className={display === "icon" ? "em-sr" : undefined}>{name}</span>
      {children}
    </>
  );
  return display !== "toggle" ? (
    <span className="item-value" data-change={tone}>
      {value}
    </span>
  ) : (
    <button
      type="button"
      className="item-value"
      data-change={tone}
      title={name}
      aria-expanded={shown}
      onClick={() => setShown(!shown)}
    >
      {value}
      {shown && (
        <span className="resource-definition">
          {text(lang, metricInfo[id].meaning)}
        </span>
      )}
    </button>
  );
}

export function Verb({ id, lang }: { id: ActionId; lang: Lang }) {
  return (
    <>
      <SymbolIcon id={id} />
      <span>{text(lang, verbs[id])}</span>
    </>
  );
}
export function Crest({ name }: { name: string }) {
  const loc = atlas[name];
  if (!loc) return null;
  return (
    <svg
      className="em-crest"
      width="40"
      height="44"
      aria-hidden="true"
      viewBox="0 0 40 44"
    >
      <path
        fill={loc[4]}
        stroke="#ffdf94"
        strokeWidth="2"
        d="M2 6L20 1l18 5v17Q36 35 20 43 4 35 2 23Z"
      />
      <path
        stroke="#fce5a9"
        opacity=".5"
        fill="none"
        d="M5 8L20 4l15 4v15Q33 33 20 39 7 33 5 23Z"
      />
      <path
        transform="translate(8 8)"
        strokeLinejoin="round"
        strokeLinecap="round"
        d={loc[5]}
        fill="none"
        stroke="#fff4d4"
        strokeWidth="2.1"
      />
    </svg>
  );
}
export function ActionCounter({
  used,
  held,
  lang,
}: {
  used: number;
  held: number;
  lang: Lang;
}) {
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  return (
    <details className="action-counter">
      <summary aria-label={L("Team actions", "チームの行動")}>
        <span className="empire-dots" aria-hidden="true">
          {[0, 1].map((i) => (
            <i
              key={i}
              className={
                i < used ? "used" : i < used + held ? "locked" : "available"
              }
            >
              {i < used ? (
                "✓"
              ) : i < used + held ? (
                <SymbolIcon id="lock" />
              ) : null}
            </i>
          ))}
        </span>
        <b>{Math.max(0, 2 - used - held)}/2</b>
      </summary>
      <aside>
        {L("Actions", "行動")} · {L("Free", "残り")}{" "}
        {Math.max(0, 2 - used - held)} · {L("Held", "確保中")} {held} ·{" "}
        {L("Spent", "使用済み")} {used}
        <p>
          {L(
            "An offer holds one action until the other team replies.",
            "提案中は返答があるまで行動1回を確保します。",
          )}
        </p>
      </aside>
    </details>
  );
}
