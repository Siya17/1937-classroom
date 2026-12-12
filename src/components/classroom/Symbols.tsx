import { atlas } from "@/lib/empire";
import {
  copy,
  text,
  type Lang,
  type ActionId,
  type Resource,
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
const paths = {
  econ: "M2 21V10l6 3V9l6 4V9l3 2 1-8h3l1 18ZM6 17h1m4 0h1m4 0h1",
  mil: "M12 2l9 4v6q0 6-9 10-9-4-9-10V6ZM12 6v11",
  pol: "M2 8l10-6 10 6H2ZM5 11v7m5-7v7m4-7v7m5-7v7M2 21h20",
  dip: "M6 3h13q3 0 3 5h-5m2-5q-3 0-3 6v9q0 3-3 3H5q-3 0-3-5h10q0 5 3 4M5 16V5q0-2 2-2M8 8h5m-5 4h4",
  vp: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z",
  tension: "M2 18a10 10 0 1 1 20 0ZM12 17l5-8M5 10l2 1m5-6v3",
  TRADE: "M3 7h18l-5-5m5 15H3l5 5M3 7l2-2m16 12-2 2",
  ALLIANCE: "M13 16a6 6 0 1 1 0-8M11 8a6 6 0 1 1 0 8M7 12h10",
  BREAK: "M7 5a7 7 0 0 0 0 14m10-14a7 7 0 0 1 0 14M14 2l-5 10h6l-5 10",
  SPY: "M2 12Q12-3 22 12 12 27 2 12ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  WAR: "M3 21 20 4M9 4h11v11M4 10l6 1 1 6",
  SPECIAL:
    "M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3ZM3 3l2 2m14 14 2 2M3 21l2-2M19 5l2-2",
  REBUILD: "M3 12a9 9 0 1 1 3 7M3 4v8h7M12 8v8m-4-4h8",
  RESIST: "M5 22V2m0 2c6-5 7 5 15 0v10c-8 5-9-5-15 0",
  lock: "M5 10h14v11H5ZM8 10V6a4 4 0 0 1 8 0v4M12 14v3",
  map: "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17",
  medal: "M10 11 4 2h5l5 9m0-4 3-5h4l-5 10m2 4a6 6 0 1 1-12 0 6 6 0 1 1 12 0",
};
const all = {
  ...paths,
  BUILD_ECON: paths.econ,
  BUILD_MIL: paths.mil,
  BUILD_POL: paths.pol,
  BUILD_DIP: paths.dip,
};
export function SymbolIcon({
  id,
}: {
  id: ActionId | Resource | "tension" | "lock" | "map" | "medal";
}) {
  return (
    <svg
      aria-hidden="true"
      className={"em-icon em-" + id}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={all[id]} />
    </svg>
  );
}
export function Verb({ id, lang }: { id: ActionId; lang: Lang }) {
  return (
    <>
      <SymbolIcon id={id} />
      <span>
        {lang === "dual" ? (
          <>
            {verbs[id].en}
            <small lang="ja">{verbs[id].ja}</small>
          </>
        ) : (
          text(lang, verbs[id])
        )}
      </span>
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
