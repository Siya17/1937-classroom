"use client";
import { useState } from "react";
import Image from "next/image";
import {
  ACTIONS,
  themeFor,
  costText,
  unavailable,
  text,
  copy,
  type Lang,
  type ActionId,
} from "@/lib/presentation";
import { occupiedActions } from "@/lib/rules";
import type { Country, State } from "@/lib/classroom";
const GROUPS = [
  copy("Develop", "発展"),
  copy("Treaties", "条約"),
  copy("Security", "安全保障"),
  copy("Special power", "特殊能力"),
];
export default function ActionCards({
  state: s,
  country: c,
  lang,
  onChoose,
  disabled,
}: {
  state: State;
  country: Country;
  lang: Lang;
  onChoose: (id: ActionId) => void;
  disabled: boolean;
}) {
  const [group, setGroup] = useState(0);
  const available = GROUPS.map((g, index) => ({
    g,
    index,
    list: ACTIONS.filter(
      (a) =>
        a.group === index &&
        (c.master
          ? occupiedActions(c.name).includes(a.id)
          : !["REBUILD", "RESIST"].includes(a.id)),
    ),
  })).filter((g) => g.list.length);
  const activeGroup = available.some((g) => g.index === group)
    ? group
    : available[0]?.index;
  return (
    <div className="decision-groups" data-tour="cards">
      <nav
        className="decision-categories"
        aria-label={text(lang, copy("Decision categories", "行動の種類"))}
      >
        {available.map((g) => (
          <button
            key={g.index}
            aria-pressed={activeGroup === g.index}
            onClick={() => setGroup(g.index)}
          >
            {text(lang, g.g)}
          </button>
        ))}
      </nav>
      {available
        .filter(({ index }) => index === activeGroup)
        .map(({ g, index, list }) => {
          return (
            <section key={index} aria-label={text(lang, g)}>
              <div className="decision-grid">
                {list.map((a, cardIndex) => {
                  const theme = themeFor(a.id, c.name, s.round),
                    reason = unavailable(s, c, a.id, lang);
                  return (
                    <article
                      className={
                        "decision-card " + (reason ? "unavailable" : "")
                      }
                      key={a.id}
                    >
                      <Image
                        src={"/art/" + (theme?.art ?? a.art) + ".webp"}
                        alt=""
                        width={480}
                        height={240}
                        sizes="(max-width: 760px) 100vw, 480px"
                        loading={cardIndex === 0 ? "eager" : undefined}
                      />
                      <div className="decision-content">
                        <h3>
                          <button
                            className="decision-title"
                            disabled={disabled || !!reason}
                            onClick={() => onChoose(a.id)}
                          >
                            {text(lang, a.title)}{" "}
                            <span aria-hidden="true">→</span>
                          </button>
                        </h3>
                        {theme && (
                          <p className="card-category">
                            {text(lang, theme.title)}
                          </p>
                        )}
                        <p className="card-cost">
                          {costText(a.id, c, lang)}{" "}
                          <span className="card-result">
                            {text(lang, a.result)}
                          </span>
                        </p>
                        {reason && <p className="availability">{reason}</p>}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
    </div>
  );
}
