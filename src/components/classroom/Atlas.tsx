"use client";
import { useState, useRef, type CSSProperties } from "react";
import type { State, Country } from "@/lib/classroom";
import { atlas, mapRoutes } from "@/lib/empire";
import {
  countryName,
  copy,
  text,
  unavailable,
  ACTIONS,
  type Lang,
  type ActionId,
} from "@/lib/presentation";
import { Crest, SymbolIcon, Verb } from "./Symbols";

type Props = { state: State; lang: Lang };
const anchor = (name: string) => {
  const [lon, lat, x, y] = atlas[name];
  return { x, y, tx: ((lon + 106) * 1000) / 276, ty: ((82 - lat) * 350) / 115 };
};
export function Atlas({
  state: s,
  lang,
  viewer,
  select,
  highlight,
}: {
  viewer?: string;
  select?: (name: string) => void;
  highlight?: number;
} & Props) {
  const [since] = useState(() => s.events.at(-1)?.sequence ?? 0);
  const routes = mapRoutes(s, viewer);
  const pins = s.countries.filter((c) => atlas[c.name]);
  const position = (name: string) => {
    const point = anchor(name);
    if (!viewer && pins.length < 5) {
      if (name === "Japan") return { ...point, x: 910, y: 101 };
      if (name === "UK") return { ...point, x: 300 };
    }
    return point;
  };
  return (
    <div
      className={"atlas-map" + (pins.length < 5 ? " few-pins" : "")}
      aria-label={text(lang, copy("World map", "世界地図"))}
      role="group"
    >
      <svg
        className="atlas-lines"
        viewBox="0 0 1000 350"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {pins.map(({ name }) => {
          const { x, y, tx, ty } = position(name);
          return (
            <g key={name}>
              <path
                stroke="#211910"
                strokeWidth="1.6"
                d={`M${x} ${y}L${tx} ${ty}`}
              />
            </g>
          );
        })}
        {routes.map((p) => {
          if (!atlas[p.from] || !atlas[p.to]) return null;
          const { tx: x, ty: y } = anchor(p.from),
            { tx: x2, ty: y2 } = anchor(p.to),
            d = `M${x} ${y} Q${(x + x2) / 2} ${Math.max(-12, Math.min(y, y2) - Math.abs(x - x2) * 0.19 - 23)} ${x2} ${y2}`;
          return (
            <g
              key={p.id + ":" + p.sequence}
              className={p.sequence ? "route-agreed" : "route-held"}
            >
              <path
                d={d}
                stroke={p.sequence ? "#e68b0b" : "#352518"}
                opacity=".95"
                strokeWidth="6"
                fill="none"
              />
              <path
                d={d}
                stroke={p.sequence ? "#fff6af" : "#fffce8"}
                fill="none"
                strokeWidth="2.7"
              />
              {p.sequence > since && (viewer || highlight === p.sequence) && (
                <path
                  d={d}
                  pathLength="100"
                  className="route-flash"
                  fill="none"
                  stroke="#fff"
                  strokeWidth="7"
                />
              )}
            </g>
          );
        })}
      </svg>
      {pins.map(({ name }) => {
        const { tx, ty } = anchor(name);
        return (
          <i
            key={name}
            className={
              "atlas-stud" +
              (routes.some(
                (r) => r.sequence && (r.from === name || r.to === name),
              )
                ? " lit"
                : "")
            }
            style={{ left: tx / 10 + "%", top: ty / 3.5 + "%" }}
          />
        );
      })}
      {pins.map(({ name }) => {
        const { x, y } = position(name),
          style = { left: x / 10 + "%", top: y / 3.5 + "%" } as CSSProperties,
          label = countryName(name, lang),
          display =
            !viewer && name === "UK" ? "Britain" : countryName(name, "en"),
          content = (
            <>
              <Crest name={name} />
              <span>
                {lang === "dual" ? (
                  <>
                    {display}
                    <small lang="ja">{countryName(name, "ja")}</small>
                  </>
                ) : lang === "en" ? (
                  display
                ) : (
                  label
                )}
              </span>
            </>
          );
        return select && viewer !== name ? (
          <button
            type="button"
            style={style}
            className="atlas-pin"
            aria-label={label}
            key={name}
            onClick={() => select(name)}
          >
            {content}
          </button>
        ) : (
          <div
            key={name}
            style={style}
            data-name={name}
            className={"atlas-pin" + (viewer === name ? " home" : "")}
          >
            {content}
          </div>
        );
      })}
    </div>
  );
}
export function Explore({
  state: s,
  lang,
  country: c,
  choose,
  offers,
  disabled,
}: {
  country: Country;
  choose: (id: ActionId, name: string) => void;
  offers: () => void;
  disabled: boolean;
} & Props) {
  const [target, setTarget] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const t = s.countries.find((d) => d.name === target),
    L = (en: string, ja: string) => text(lang, copy(en, ja));
  const show = (name: string) => {
    setTarget(name);
    if (!dialog.current?.open) dialog.current?.showModal();
    requestAnimationFrame(() => {
      dialog.current?.querySelector<HTMLElement>("h2")?.focus();
      const scroll = dialog.current?.querySelector(".expanded-atlas");
      if (scroll)
        scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) * 0.45;
    });
  };
  const buttons = s.countries
    .filter((d) => d.name !== c.name)
    .map((d) => (
      <button key={d.name} onClick={() => show(d.name)}>
        <Crest name={d.name} />
        <span>{countryName(d.name, lang)}</span>
      </button>
    ));
  const choices = ACTIONS.filter(
    (a) => a.target && !unavailable(s, c, a.id, lang, t),
  );
  const pending = s.proposals.find(
    (p) =>
      p.status === "PENDING" &&
      ((p.from === c.name && p.to === target) ||
        (p.from === target && p.to === c.name)),
  );
  return (
    <section className="atlas-world">
      <Atlas state={s} lang={lang} viewer={c.name} select={show} />
      <button
        aria-label={L("Map", "地図")}
        className="atlas-expand"
        onClick={() => show("")}
      >
        <SymbolIcon id="map" />
        {L("Map", "地図")}
      </button>
      <div className="crest-row">{buttons}</div>
      <dialog
        ref={dialog}
        onClose={() => setTarget(undefined)}
        className="atlas-sheet"
        aria-labelledby="atlas-selection"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div>
          <header>
            <h2 id="atlas-selection" tabIndex={-1}>
              {t ? (
                <>
                  <Crest name={t.name} />
                  {countryName(t.name, lang)}
                </>
              ) : (
                L("Choose a country", "国を選択")
              )}
            </h2>
            <button
              aria-label={L("Close", "閉じる")}
              onClick={() => dialog.current?.close()}
            >
              ×
            </button>
          </header>
          {t ? (
            <>
              <div className="atlas-choices">
                {pending && (
                  <button
                    onClick={() => {
                      dialog.current?.close();
                      offers();
                    }}
                  >
                    {pending.to === c.name
                      ? L("Reply", "返答")
                      : L("Pending", "返答待ち")}
                  </button>
                )}
                {choices.map((a) => (
                  <button
                    key={a.id}
                    disabled={disabled}
                    onClick={() => {
                      dialog.current?.close();
                      choose(a.id, t.name);
                    }}
                  >
                    <Verb id={a.id} lang={lang} />
                  </button>
                ))}
              </div>
              {!choices.length && (
                <p>
                  {L("No available actions", "行動できません")} ·{" "}
                  {unavailable(s, c, "TRADE", lang, t)}
                </p>
              )}
              <button onClick={() => show("")}>← {L("Map", "地図")}</button>
            </>
          ) : (
            target === "" && (
              <>
                <div className="expanded-atlas">
                  <Atlas state={s} lang={lang} viewer={c.name} select={show} />
                </div>
                <div className="crest-row">{buttons}</div>
              </>
            )
          )}
        </div>
      </dialog>
    </section>
  );
}
