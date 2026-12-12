"use client";
import { useMemo, useState } from "react";
import { Verb } from "./Symbols";
import { miniatures } from "@/lib/portrait";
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
import { suggestions } from "@/lib/suggestions";
import { countryName, RESOURCE_INFO, goals } from "@/lib/presentation";
import { actionsLeft } from "@/lib/classroom";
import {
  BUILD_RULES,
  allianceCost,
  TRADE_COST,
  occupiedActions,
} from "@/lib/rules";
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
  onOffer,
  disabled,
}: {
  state: State;
  country: Country;
  lang: Lang;
  onOffer: (id: string) => void;
  onChoose: (id: ActionId, partner?: string) => void;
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
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  const choices = useMemo(() => suggestions(s, c), [s, c]);
  const held = s.proposals.filter(
    (p) => p.from === c.name && p.status === "PENDING",
  );
  const spent = !actionsLeft(s, c);
  return (
    <div className="decision-groups" data-tour="cards">
      {held.length > 0 && (
        <p className="hint">
          {L("Waiting for a reply from ", "返答待ちの国：")}
          {held.map((p) => countryName(p.to, lang)).join(", ")}
        </p>
      )}
      {spent && (
        <p role="status">
          {c.used === 2
            ? L(
                "Both actions used. Follow the world updates until the next round.",
                "行動を2回使いました。次のラウンドまで情勢を確認しましょう。",
              )
            : L(
                "Check Diplomacy to manage your offers.",
                "外交で提案を確認できます。",
              )}
        </p>
      )}
      {!!choices.length && (
        <section
          className="suggestions"
          aria-label={L("Suggested moves", "おすすめの行動")}
        >
          {choices.map(
            ({ id, partner, offer, low, high, tension, gain: amount }) => {
              const a = ACTIONS.find((a) => a.id === id)!;
              const build = BUILD_RULES[id];
              const cost = partner
                ? id === "TRADE"
                  ? TRADE_COST
                  : allianceCost(c.name, partner.name)
                : 0;
              const gain =
                id === "TRADE" ? RESOURCE_INFO.econ : RESOURCE_INFO.pol;
              const hint = partner
                ? copy(
                    (offer ? "On agreement" : "If accepted") +
                      ", each pays " +
                      cost +
                      " influence. Your " +
                      gain.en.toLowerCase() +
                      " +" +
                      amount +
                      ".",
                    (offer ? "合意時" : "相手が合意した場合") +
                      "、双方が外交力" +
                      cost +
                      "を消費。自国の" +
                      gain.ja +
                      "＋" +
                      amount +
                      "。",
                  )
                : build
                  ? copy(
                      "Spend " +
                        build.amount +
                        " " +
                        RESOURCE_INFO[build.cost].en.toLowerCase() +
                        ". Gain " +
                        (c[build.gain] === 14 ? "1" : "1–2") +
                        " " +
                        RESOURCE_INFO[build.gain].en.toLowerCase() +
                        ".",
                      RESOURCE_INFO[build.cost].ja +
                        build.amount +
                        "を消費。" +
                        RESOURCE_INFO[build.gain].ja +
                        "が" +
                        (c[build.gain] === 14 ? "1" : "1〜2") +
                        "上昇。",
                    )
                  : a.result;
              const reason = offer
                ? copy("Incoming offer", "届いた提案")
                : partner
                  ? tension < s.tension
                    ? copy("Lower tension", "緊張緩和")
                    : copy("Work together", "他国と協力")
                  : id === goals(c).practice &&
                      c[goals(c).resource] < goals(c).target
                    ? copy("Towards your goal", "目標に近づく")
                    : id === "BUILD_DIP" && s.round < s.totalRounds
                      ? copy("Prepare for talks", "交渉の準備")
                      : copy("Act independently", "自国だけで実行");
              const title = partner
                ? copy(
                    (id === "TRADE" ? "Trade with " : "Ally with ") +
                      countryName(partner.name, "en"),
                    countryName(partner.name, "ja") +
                      (id === "TRADE" ? "と貿易" : "と同盟"),
                  )
                : a.title;
              return (
                <button
                  key={id + (partner?.name ?? "")}
                  className="suggestion"
                  style={
                    miniatures
                      ? {
                          backgroundImage:
                            "linear-gradient(95deg,#041526de,#081a2cb0),url(/cities/" +
                            (id === "TRADE"
                              ? "port"
                              : id === "ALLIANCE" || id === "BUILD_DIP"
                                ? "globe"
                                : c.name) +
                            ".webp)",
                        }
                      : undefined
                  }
                  disabled={disabled}
                  onClick={() =>
                    offer ? onOffer(offer) : onChoose(id, partner?.name)
                  }
                >
                  {miniatures ? (
                    <>
                      <span className="suggestion-icon">
                        <Verb id={id} lang={lang} />
                      </span>
                      <span className="suggestion-target">
                        {partner && countryName(partner.name, lang)}
                        <small>{text(lang, reason)}</small>
                      </span>
                      <span className="em-sr">
                        {text(lang, title)} {text(lang, hint)}
                      </span>
                    </>
                  ) : (
                    <>
                      <Image
                        src={"/art/" + a.art + ".webp"}
                        alt=""
                        width={240}
                        height={240}
                        sizes="(max-width:760px) 90px, 130px"
                      />
                      <span>
                        <small>{text(lang, reason)}</small>
                        {lang !== "ja" && <b lang="en">{title.en}</b>}
                        {lang !== "en" && <b lang="ja">{title.ja}</b>}
                        {lang !== "ja" && <span lang="en">{hint.en}</span>}
                        {lang !== "en" && <span lang="ja">{hint.ja}</span>}
                        <em>
                          {L("Round estimate", "予想点")} +{low}
                          {low !== high ? "–" + high : ""}
                          {tension !== s.tension &&
                            " · " +
                              L("Tension", "緊張度") +
                              " " +
                              s.tension +
                              " → " +
                              tension}
                        </em>
                      </span>
                      <i aria-hidden="true">›</i>
                    </>
                  )}
                </button>
              );
            },
          )}
        </section>
      )}
      <details
        key={s.round}
        className="action-menu"
        open={!choices.length && !spent}
      >
        <summary>{L("All actions", "すべての行動")}</summary>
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
                        {!miniatures && (
                          <Image
                            src={"/art/" + (theme?.art ?? a.art) + ".webp"}
                            alt=""
                            width={480}
                            height={240}
                            sizes="(max-width: 760px) 100vw, 480px"
                            loading={cardIndex === 0 ? "eager" : undefined}
                          />
                        )}
                        <div className="decision-content">
                          <h3>
                            <button
                              className="decision-title"
                              disabled={disabled || !!reason}
                              onClick={() => onChoose(a.id)}
                            >
                              {miniatures ? (
                                <>
                                  <Verb id={a.id} lang={lang} />
                                  <span className="em-sr">
                                    {text(lang, a.title)}
                                  </span>
                                </>
                              ) : (
                                text(lang, a.title)
                              )}{" "}
                              <span aria-hidden="true">→</span>
                            </button>
                          </h3>
                          {!miniatures && theme && (
                            <p className="card-category">
                              {text(lang, theme.title)}
                            </p>
                          )}
                          <p className={miniatures ? "em-sr" : "card-cost"}>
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
      </details>
    </div>
  );
}
