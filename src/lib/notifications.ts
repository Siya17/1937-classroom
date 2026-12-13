import type { Event, State } from "./classroom";
import { EVENT_DECK } from "./gameEngine";
import {
  CALM_MAX,
  ORDERS_PER_ROUND,
  RISING_MAX,
  WAR_RESULT,
  peaceBonus,
  tensionZone,
} from "./rules";
import { isPublicNews, standings } from "./board";
import { roundProgress } from "./progress";
import { changeLines } from "./outcome";
import {
  ACTIONS,
  battleTitle,
  copy,
  countryName,
  eventTitle,
  readable,
  text,
  type Lang,
} from "./presentation";
import type { Tone } from "./outcome";

/** What the main button of a notice does. */
export type NoticeAction =
  "offer" | "recap" | "world" | "diplomacy" | "close-round" | "decisions";
export type Notice = {
  id: string;
  /** Kept stable: the e2e tests and styles use `notification-<kind>`. */
  kind:
    | "offer"
    | "reply"
    | "news"
    | "round"
    | "event"
    | "team"
    | "warning"
    | "result";
  tone: Tone;
  icon: string;
  /** A big centre card that waits for a tap, rather than a corner card. */
  spotlight: boolean;
  title: string;
  headline?: string;
  message: string;
  lines?: string[];
  proposalId?: string;
  action?: NoticeAction;
  /** The event this notice is about, for ordering and de-duplication. */
  sequence?: number;
};
const ZONE_WORDS = {
  CALM: copy("Calm", "落ち着いている"),
  RISING: copy("Rising", "高まっている"),
  DANGER: copy("Dangerous", "危険"),
  WAR: copy("General war", "全面戦争"),
};
function ordinal(n: number, lang: Lang) {
  const en =
    n % 10 === 1 && n % 100 !== 11
      ? n + "st"
      : n % 10 === 2 && n % 100 !== 12
        ? n + "nd"
        : n % 10 === 3 && n % 100 !== 13
          ? n + "rd"
          : n + "th";
  return text(lang, copy(en, n + "位"));
}
/** Notices about world tension changing zone, for anyone in the room. */
export function tensionNotices(
  events: Event[],
  lang: Lang,
  generalWar = false,
): Notice[] {
  if (generalWar) return [];
  return events.flatMap((e) => {
    if (!e.tension || e.kind === "GENERAL_WAR") return [];
    const from = tensionZone(e.tension.before, false),
      to = tensionZone(e.tension.after, false);
    if (from === to || to === "WAR") return [];
    const bonus = peaceBonus(e.tension.after, false),
      level = `${e.tension.after}/10`,
      zone = ZONE_WORDS[to];
    const message =
      to === "DANGER"
        ? copy(
            `World tension is ${zone.en} (${level}): no peace bonus at the end, and at 10 general war breaks out.`,
            `世界の緊張度は「${zone.ja}」（${level}）：最後の平和ボーナスはなく、10で全面戦争になります。`,
          )
        : copy(
            `World tension is now ${zone.en} (${level}). If the game ended now, every independent country would earn +${bonus}.`,
            `世界の緊張度は「${zone.ja}」（${level}）。今ゲームが終われば、独立国すべてに+${bonus}。`,
          );
    return [
      {
        id: "tension:" + e.sequence,
        kind: "event" as const,
        tone: to === "CALM" ? ("good" as const) : ("alert" as const),
        icon: to === "CALM" ? "✓" : "▲",
        spotlight: false,
        title: text(lang, copy("World tension", "世界の緊張度")),
        message: text(lang, message),
        action: "world" as const,
        sequence: e.sequence,
      },
    ];
  });
}
/**
 * What the start of this round (its world event, and general war) did to a
 * country's resources, as "Economy 7 → 6" lines.
 */
export function worldEventEffect(
  s: Pick<State, "events" | "round">,
  country: string,
  lang: Lang,
) {
  const started = s.events.filter(
      (e) =>
        e.round === s.round &&
        e.command?.type === "START" &&
        e.category === "EVENT",
    ),
    latest = started.at(-1);
  if (!started.some((e) => e.worldDraw)) {
    const change = latest?.changes?.find((c) => c.country === country);
    return change ? changeLines(change.before, change.after, lang) : [];
  }
  return started.flatMap((e) => {
    const change = e.changes?.find((c) => c.country === country);
    const lines = change ? changeLines(change.before, change.after, lang) : [];
    return e.ongoingPenalty
      ? lines.map(
          (line) => (lang === "ja" ? "全面戦争 · " : "General war · ") + line,
        )
      : lines;
  });
}
export function worldTensionChange(s: State, lang: Lang) {
  const t = s.events.find((e) => e.round === s.round && e.worldDraw)?.tension;
  return t
    ? [
        (lang === "ja" ? "世界の緊張度 " : "World tension ") +
          t.before +
          " → " +
          t.after,
      ]
    : [];
}
/** The round's world event, as it reached this country. */
function roundStart(s: State, country: string, lang: Lang): Notice[] {
  const worldEvent = EVENT_DECK.find((event) => event.code === s.event);
  if (!worldEvent || !["RUNNING", "PAUSED"].includes(s.phase)) return [];
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    final = s.round >= s.totalRounds,
    effect = worldEventEffect(s, country, lang);
  return [
    {
      id: "news:" + s.round,
      kind: "news",
      tone: final ? "alert" : "info",
      icon: "◉",
      spotlight: true,
      title: final
        ? L(
            `World news · Final round ${s.round} of ${s.totalRounds}`,
            `世界ニュース・最終ラウンド ${s.round}/${s.totalRounds}`,
          )
        : L(
            `World news · Round ${s.round} of ${s.totalRounds}`,
            `世界ニュース・ラウンド ${s.round}/${s.totalRounds}`,
          ),
      headline: text(lang, copy(worldEvent.name_en, worldEvent.name_ja)),
      message: text(
        lang,
        readable(copy(worldEvent.desc_en, worldEvent.desc_ja)),
      ),
      lines: [
        effect.length
          ? L("Your country: ", "自国：") + effect.join(" · ")
          : L(
              "Your country's resources are unchanged.",
              "自国の資源は変わりません。",
            ),
        L(
          `Your team has ${ORDERS_PER_ROUND} actions this round. Talk to other teams, then decide.`,
          `このラウンドのチームの行動は${ORDERS_PER_ROUND}回です。他のチームと話してから決めましょう。`,
        ),
        ...worldTensionChange(s, lang),
        ...(final
          ? [
              s.generalWar
                ? L(
                    "This is the last round. General war has broken out, so there is no peace bonus.",
                    "最終ラウンドです。全面戦争のため平和ボーナスはありません。",
                  )
                : L(
                    `This is the last round. If world tension is ${CALM_MAX} or less when it ends, every independent country earns +${peaceBonus(0, false)}. It is ${s.tension} now (+${peaceBonus(s.tension, false)}).`,
                    `最終ラウンドです。終了時に世界の緊張度が${CALM_MAX}以下なら独立国すべてに+${peaceBonus(0, false)}。現在は${s.tension}（+${peaceBonus(s.tension, false)}）。`,
                  ),
            ]
          : []),
      ],
      action: "decisions",
    },
  ];
}
/** The notices a team should see now. */
export function getNotices(s: State, country: string, lang: Lang): Notice[] {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    name = (n: string) => countryName(n, lang);
  const offers: Notice[] = s.proposals
    .filter((p) => p.to === country && p.status === "PENDING")
    .map((p) => ({
      id: "offer:" + p.id,
      proposalId: p.id,
      kind: "offer",
      tone: "info",
      icon: "✉",
      spotlight: false,
      title: L("Incoming proposal", "新しい提案"),
      message:
        name(p.from) +
        " " +
        text(
          lang,
          p.kind === "ALLIANCE"
            ? copy("proposes an alliance.", "が同盟を提案しています。")
            : copy("proposes a trade agreement.", "が貿易を提案しています。"),
        ),
      action: "offer",
    }));
  const replies: Notice[] = s.proposals
    .filter(
      (p) =>
        p.round === s.round &&
        ((p.from === country &&
          ["ACCEPTED", "DECLINED", "CANCELLED"].includes(p.status)) ||
          (p.to === country && p.status === "CANCELLED")),
    )
    .flatMap<Notice>((p) => {
      const other = p.from === country ? p.to : p.from,
        mine = p.from === country,
        en = countryName(other, "en"),
        ja = countryName(other, "ja"),
        reply = (tone: Tone, message: string): Notice[] => [
          {
            id: "reply:" + p.id + ":" + p.status,
            proposalId: p.id,
            kind: "reply",
            tone,
            icon: tone === "good" ? "✓" : tone === "bad" ? "✖" : "✉",
            spotlight: false,
            title: L("Treaty reply", "提案への返答"),
            message,
            action: "diplomacy",
          },
        ];
      if (p.status === "ACCEPTED")
        return reply(
          "good",
          name(other) +
            " " +
            text(
              lang,
              copy("accepted your proposal.", "が提案を承認しました。"),
            ),
        );
      if (p.status === "DECLINED")
        return reply(
          "info",
          name(other) +
            " " +
            text(
              lang,
              copy(
                "declined your proposal. The action it held is free again.",
                "が提案を拒否しました。確保していた行動は戻りました。",
              ),
            ),
        );
      // Cancelled: by an occupation (recorded on the offer), or by its sender.
      if (p.endedByOccupation === other)
        return reply(
          "bad",
          mine
            ? L(
                `Your alliance offer to ${en} ended because it was occupied. The action it held is free again.`,
                `${ja}が占領されたため、同盟の提案は終了しました。確保していた行動は戻りました。`,
              )
            : L(
                `${en}'s alliance offer ended because it was occupied.`,
                `${ja}が占領されたため、同盟の提案は終了しました。`,
              ),
        );
      if (p.endedByOccupation === country)
        return reply(
          "bad",
          mine
            ? L(
                `Your alliance offer to ${en} ended because your country was occupied. The action it held is free again.`,
                `自国が占領されたため、${ja}への同盟の提案は終了しました。確保していた行動は戻りました。`,
              )
            : L(
                `${en}'s alliance offer ended because your country was occupied.`,
                `自国が占領されたため、${ja}からの同盟の提案は終了しました。`,
              ),
        );
      // A team that cancels its own offer already knows; tell the other side.
      if (mine) return [];
      return reply(
        "info",
        name(other) +
          " " +
          text(
            lang,
            copy("withdrew the proposal.", "が提案を取り消しました。"),
          ),
      );
    });
  const thisRound = s.events.filter((e) => e.round === s.round);
  const events = thisRound.flatMap<Notice>((e) => {
    const change = e.changes?.find((c) => c.country === country),
      lines = change ? changeLines(change.before, change.after, lang) : [],
      base = { id: "event:" + e.sequence, sequence: e.sequence };
    if (e.kind === "SABOTAGE" && e.target === country)
      return [
        {
          ...base,
          kind: "event",
          tone: "bad",
          icon: "✖",
          spotlight: false,
          title: L("Country update", "自国への連絡"),
          message: L(
            lines.length
              ? "Your country was sabotaged. Nobody has been told who did it."
              : "Sabotage hit an empty resource. No loss.",
            lines.length
              ? "自国が破壊工作を受けました。誰の仕業かは公表されていません。"
              : "対象の資源はすでに0で、損失はありません。",
          ),
          lines,
        },
      ];
    if (e.kind === "SPY_CAUGHT" && e.target === country) {
      const spy = e.changes?.find((c) => c.country !== country)?.country;
      return [
        {
          ...base,
          kind: "event",
          tone: "info",
          icon: "◎",
          spotlight: false,
          title: L("Country update", "自国への連絡"),
          message: spy
            ? L(
                `${countryName(spy, "en")}'s agents were caught in your country. Your resources are safe.`,
                `${countryName(spy, "ja")}の工作員が自国で摘発されました。資源は無事です。`,
              )
            : L(
                "Foreign agents were caught in your country.",
                "外国の工作員が自国で摘発されました。",
              ),
          action: "world",
        },
      ];
    }
    if (e.kind === "GENERAL_WAR")
      return [
        {
          ...base,
          kind: "event",
          tone: "alert",
          icon: "✖",
          spotlight: true,
          title: L("World news", "世界ニュース"),
          headline: L("General war has broken out", "全面戦争が勃発"),
          message: L(
            "World tension reached 10. The peace bonus is lost, and every independent country loses 1 economy at the start of each round.",
            "世界の緊張度が10に達しました。平和ボーナスは失われ、独立国は毎ラウンドの開始時に経済力を1失います。",
          ),
          action: "world",
        },
      ];
    if (e.category === "ROUND") {
      const summary = s.summaries.find((x) => x.round === e.round),
        me = s.countries.find((c) => c.name === country),
        place = standings(s.countries).find((c) => c.name === country)?.place,
        final = s.phase === "FINISHED" || s.phase === "ARCHIVED",
        tribute = thisRound
          .filter((t) => t.kind === "TRIBUTE")
          .flatMap((t) => t.tribute ?? []),
        paid = tribute.find((t) => t.from === country),
        received = tribute.filter((t) => t.to === country).length,
        // Whether peace held, as scored when the last round closed.
        tension = summary?.tension ?? s.tension,
        peace = peaceBonus(tension, s.generalWar),
        peaceLine =
          !final || !summary
            ? null
            : s.generalWar
              ? L(
                  "No peace bonus: general war broke out.",
                  "全面戦争が起きたため、平和ボーナスはありません。",
                )
              : !peace
                ? L(
                    `No peace bonus: world tension ended at ${tension}, above ${RISING_MAX}.`,
                    `平和ボーナスなし：世界の緊張度が${tension}で終わり、${RISING_MAX}を超えていました。`,
                  )
                : summary.resources[country]?.master
                  ? L(
                      `Independent countries earned a +${peace} peace bonus at world tension ${tension}. Occupied countries earn none.`,
                      `世界の緊張度${tension}で、独立国は平和ボーナス+${peace}を獲得しました。占領下の国には付きません。`,
                    )
                  : L(
                      `Includes the +${peace} peace bonus: world tension ended at ${tension}.`,
                      `平和ボーナス+${peace}を含みます（世界の緊張度は${tension}で終了）。`,
                    );
      return [
        {
          ...base,
          kind: "round",
          tone: "info",
          icon: "✦",
          spotlight: true,
          title: final
            ? L("Game over", "ゲーム終了")
            : L(`Round ${e.round} closed`, `ラウンド${e.round}終了`),
          headline:
            summary && me
              ? L(
                  `+${summary.scores[country] ?? 0} at round close · ${me.vp} total victory points`,
                  `ラウンド終了時に+${summary.scores[country] ?? 0}・合計${me.vp}勝利点`,
                )
              : L("The round has closed", "ラウンドが終了しました"),
          message: place
            ? final
              ? L(
                  `Your country finished ${ordinal(place, "en")} of ${s.countries.length}.`,
                  `自国は${s.countries.length}か国中${ordinal(place, "ja")}でした。`,
                )
              : L(
                  `Your country is ${ordinal(place, "en")} of ${s.countries.length}. Wait for your teacher to start the next round.`,
                  `自国は${s.countries.length}か国中${ordinal(place, "ja")}です。教員が次のラウンドを始めるまで待ちましょう。`,
                )
            : L("Review your victory points.", "勝利点を確認しましょう。"),
          lines: [
            ...(peaceLine ? [peaceLine] : []),
            ...(paid
              ? [
                  L(
                    `You paid 1 economy in tribute to ${countryName(paid.to, "en")}.`,
                    `${countryName(paid.to, "ja")}に経済力1を貢納しました。`,
                  ),
                ]
              : []),
            ...(received
              ? [
                  L(
                    `You received ${received} economy in tribute.`,
                    `貢納として経済力${received}を受け取りました。`,
                  ),
                ]
              : []),
          ],
          action: "recap",
        },
      ];
    }
    if (e.battle && e.battle.defender === country) {
      const b = e.battle;
      return [
        {
          ...base,
          kind: "event",
          tone: b.won ? "bad" : "good",
          icon: "⚔",
          spotlight: true,
          title: L("Your country was attacked", "自国が攻撃されました"),
          headline: b.won
            ? b.occupied
              ? L(
                  `${countryName(b.attacker, "en")} won (${b.attack} to ${b.defense}) and occupied your country`,
                  `${countryName(b.attacker, "ja")}が勝利（${b.attack}対${b.defense}）し、自国は占領されました`,
                )
              : L(
                  `${countryName(b.attacker, "en")} won, ${b.attack} to ${b.defense}`,
                  `${countryName(b.attacker, "ja")}の勝利（${b.attack}対${b.defense}）`,
                )
            : L(
                `You held off ${countryName(b.attacker, "en")}, ${b.defense} to ${b.attack}`,
                `${countryName(b.attacker, "ja")}の攻撃を退けました（${b.defense}対${b.attack}）`,
              ),
          message: b.occupied
            ? L(
                "Occupied countries can rebuild, work towards independence, and still offer trades.",
                "占領中も復興、独立に向けた行動、貿易の提案ができます。",
              )
            : b.won
              ? L(
                  "Check your resources before your next decision.",
                  "次の行動の前に資源を確認しましょう。",
                )
              : L(
                  "Your defence earned victory points.",
                  "防衛に成功して勝利点を獲得しました。",
                ),
          lines,
          action: "decisions",
        },
      ];
    }
    if (e.battle && e.battle.endedAlliances.includes(country))
      return [
        {
          ...base,
          id: "ally-ended:" + e.sequence,
          kind: "event",
          tone: "bad",
          icon: "✖",
          spotlight: false,
          title: L("Alliance ended", "同盟の終了"),
          message: L(
            `Your alliance with ${countryName(e.battle.defender, "en")} ended: it was occupied by ${countryName(e.battle.attacker, "en")}.`,
            `${countryName(e.battle.defender, "ja")}が${countryName(e.battle.attacker, "ja")}に占領されたため、同盟は終了しました。`,
          ),
          action: "world",
        },
      ];
    if (change && change.before.master && !change.after.master)
      return [
        {
          ...base,
          id: "status:" + e.round + ":" + e.at + ":independent",
          kind: "event",
          tone: "good",
          icon: "★",
          spotlight: true,
          title: L("Country update", "自国への連絡"),
          headline: L(
            "Your country is independent again",
            "自国が再び独立しました",
          ),
          message: L(
            "You can use every decision card again.",
            "すべての行動カードを再び使えます。",
          ),
          lines,
          action: "decisions",
        },
      ];
    // Older saved games have battles without the battle data.
    if (
      change &&
      !e.battle &&
      change.after.master &&
      change.before.master !== change.after.master
    )
      return [
        {
          ...base,
          id: "status:" + e.round + ":" + e.at + ":" + change.after.master,
          kind: "event",
          tone: "bad",
          icon: "✖",
          spotlight: true,
          title: L("Country update", "自国への連絡"),
          headline: L("Your country is now occupied", "自国が占領されました"),
          message: L(
            "You can rebuild, work towards independence, and still offer trades.",
            "復興、独立に向けた行動、貿易の提案ができます。",
          ),
          lines,
        },
      ];
    if (
      e.command?.type === "ORDER" &&
      e.command.action === "BREAK" &&
      e.command.target === country &&
      e.actor
    ) {
      const who = e.actor;
      return [
        {
          ...base,
          kind: "event",
          tone: "bad",
          icon: "✖",
          spotlight: false,
          title: L("Alliance ended", "同盟の終了"),
          message: L(
            `${countryName(who, "en")} left its alliance with your country.`,
            `${countryName(who, "ja")}が自国との同盟を解消しました。`,
          ),
          action: "world",
        },
      ];
    }
    if (change && e.command?.type === "ADJUST" && e.command.target === country)
      return [
        {
          ...base,
          kind: "event",
          tone: "info",
          icon: "✎",
          spotlight: false,
          title: L("Country update", "自国への連絡"),
          message:
            L(
              "Your teacher adjusted your country’s resources or points.",
              "教員が自国の資源または得点を調整しました。",
            ) + (e.command.reason ? " — " + e.command.reason : ""),
          lines,
        },
      ];
    // A teammate's decision, made on another device.
    if (
      e.actor === country &&
      e.command &&
      ["ORDER", "PROPOSE", "ACCEPT", "DECLINE", "CANCEL"].includes(
        e.command.type,
      )
    )
      return [
        {
          ...base,
          id: "team:" + e.sequence,
          kind: "team",
          tone: "info",
          icon: "◆",
          spotlight: false,
          title: L("Your team acted", "チームが行動しました"),
          message: teamMessage(e, s, lang),
          lines,
          action: e.command.type === "ORDER" ? "decisions" : "diplomacy",
        },
      ];
    return [];
  });
  return Array.from(
    new Map(
      [
        ...offers,
        ...replies,
        ...roundStart(s, country, lang),
        ...events,
        ...tensionNotices(thisRound, lang, s.generalWar),
      ].map((n) => [n.id, n]),
    ).values(),
  );
}
function teamMessage(e: Event, s: State, lang: Lang) {
  if (e.battle) return battleTitle(e.battle, lang);
  if (e.kind === "LIBERATION") return eventTitle(e, lang);
  const cmd = e.command!,
    other = cmd.target
      ? countryName(cmd.target, lang)
      : (() => {
          const p = s.proposals.find((p) => p.id === cmd.proposalId);
          return p ? countryName(p.from === e.actor ? p.to : p.from, lang) : "";
        })();
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  if (cmd.type === "PROPOSE")
    return L(`Sent a proposal to ${other}.`, `${other}に提案を送りました。`);
  if (cmd.type === "ACCEPT")
    return L(
      `Accepted the agreement with ${other}.`,
      `${other}との合意を承認しました。`,
    );
  if (cmd.type === "DECLINE")
    return L(`Declined ${other}'s proposal.`, `${other}の提案を拒否しました。`);
  if (cmd.type === "CANCEL")
    return L(
      `Cancelled the proposal to ${other}.`,
      `${other}への提案を取り消しました。`,
    );
  const action = ACTIONS.find((a) => a.id === cmd.action);
  return (
    (action ? text(lang, action.title) : text(lang, e.message)) +
    (cmd.target ? " → " + other : "")
  );
}

/** Corner cards for the teacher: what needs a decision or deserves a look. */
export function getTeacherNotices(s: State, lang: Lang): Notice[] {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    progress = roundProgress(s),
    thisRound = s.events.filter((e) => e.round === s.round);
  const notices: Notice[] = [];
  if (s.phase === "RUNNING" && progress.allDone)
    notices.push({
      id: "alldone:" + s.round,
      kind: "warning",
      tone: "good",
      icon: "✓",
      spotlight: false,
      title: L("Round progress", "ラウンドの進み具合"),
      message: L(
        "Every team has finished its actions. You can close the round early.",
        "全チームが行動を終えました。ラウンドを早めに終了できます。",
      ),
      action: "close-round",
    });
  for (const e of thisRound) {
    if (e.category === "ROUND")
      notices.push({
        id: "event:" + e.sequence,
        sequence: e.sequence,
        kind: "round",
        tone: "info",
        icon: "✦",
        spotlight: false,
        title:
          s.phase === "FINISHED" || s.phase === "ARCHIVED"
            ? L("Game over", "ゲーム終了")
            : L(`Round ${e.round} scored`, `ラウンド${e.round}採点済み`),
        message:
          s.phase === "FINISHED" || s.phase === "ARCHIVED"
            ? L(
                "Final standings are ready.",
                "最終順位を確認して振り返りましょう。",
              )
            : L(
                "Discuss the round, then start the next one.",
                "ラウンドを振り返ってから、次のラウンドを始めましょう。",
              ),
        action: "world",
      });
    if (e.battle)
      notices.push({
        id: "event:" + e.sequence,
        sequence: e.sequence,
        kind: "event",
        tone: "alert",
        icon: "⚔",
        spotlight: false,
        title: L("Battle", "戦闘"),
        message: battleTitle(e.battle, lang),
        action: "world",
      });
    if (e.kind === "GENERAL_WAR")
      notices.push({
        id: "event:" + e.sequence,
        sequence: e.sequence,
        kind: "event",
        tone: "alert",
        icon: "✖",
        spotlight: false,
        title: L("World news", "世界ニュース"),
        message: L(
          "General war has broken out: the peace bonus is lost.",
          "全面戦争が勃発しました。平和ボーナスは失われました。",
        ),
        action: "world",
      });
  }
  return [...notices, ...tensionNotices(thisRound, lang, s.generalWar)];
}

/** Client-side countdown warnings, once per round. */
export function timeWarnings(
  s: Pick<State, "phase" | "round">,
  seconds: number,
  lang: Lang,
): Notice[] {
  if (s.phase !== "RUNNING" || seconds <= 0) return [];
  const L = (en: string, ja: string) => text(lang, copy(en, ja));
  const warn = (at: number, en: string, ja: string): Notice => ({
    id: `warn:${s.round}:${at}`,
    kind: "warning",
    tone: "alert",
    icon: "⏱",
    spotlight: false,
    title: L("Time", "残り時間"),
    message: L(en, ja),
  });
  if (seconds <= 15)
    return [
      warn(
        15,
        "15 seconds left. Confirm any decision now.",
        "残り15秒。行動は今すぐ確定しましょう。",
      ),
    ];
  if (seconds <= 60)
    return [
      warn(
        60,
        "1 minute left in this round. Agree on your last decisions.",
        "このラウンドは残り1分です。最後の行動を決めましょう。",
      ),
    ];
  return [];
}

/**
 * Big cards for the projector: public developments after `since` (the last
 * event sequence the board had when it opened), oldest first.
 */
export function projectorNotices(
  s: State,
  since: number,
  lang: Lang,
): Notice[] {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    fresh = s.events.filter((e) => e.sequence > since && isPublicNews(e)),
    started = new Set<number>(),
    cards: Notice[] = [];
  const card = (
    e: Event,
    n: Omit<Notice, "spotlight" | "sequence" | "kind"> & {
      kind?: Notice["kind"];
    },
  ) =>
    cards.push({ kind: "event", ...n, spotlight: true, sequence: e.sequence });
  for (const e of fresh) {
    // The round's world event: the start's first event without a kind. An oil
    // find, logged separately, has a kind of its own.
    if (
      e.category === "EVENT" &&
      e.command?.type === "START" &&
      !e.kind &&
      !started.has(e.round)
    ) {
      started.add(e.round);
      const worldEvent =
        e.round === s.round
          ? EVENT_DECK.find((d) => d.code === s.event)
          : undefined;
      card(e, {
        id: "start:" + e.round,
        kind: "news",
        tone: e.round >= s.totalRounds ? "alert" : "info",
        icon: "◉",
        title:
          e.round >= s.totalRounds
            ? L(
                `Final round ${e.round} of ${s.totalRounds} begins`,
                `最終ラウンド ${e.round}/${s.totalRounds} 開始`,
              )
            : L(
                `Round ${e.round} of ${s.totalRounds} begins`,
                `ラウンド ${e.round}/${s.totalRounds} 開始`,
              ),
        headline: worldEvent
          ? text(lang, copy(worldEvent.name_en, worldEvent.name_ja))
          : text(lang, e.message),
        message: worldEvent
          ? text(lang, readable(copy(worldEvent.desc_en, worldEvent.desc_ja)))
          : "",
      });
    } else if (e.battle)
      card(e, {
        id: "event:" + e.sequence,
        tone: "alert",
        icon: "⚔",
        title: L("Battle", "戦闘"),
        headline: battleTitle(e.battle, lang),
        message: e.battle.won
          ? L(
              `${countryName(e.battle.attacker, "en")} wins ${WAR_RESULT.victoryPoints} victory points.`,
              `${countryName(e.battle.attacker, "ja")}が勝利点${WAR_RESULT.victoryPoints}を獲得。`,
            )
          : L(
              `${countryName(e.battle.defender, "en")} wins ${WAR_RESULT.defenderPoints} victory points for its defence.`,
              `${countryName(e.battle.defender, "ja")}が防衛で勝利点${WAR_RESULT.defenderPoints}を獲得。`,
            ),
      });
    else if (e.kind === "LIBERATION")
      card(e, {
        id: "event:" + e.sequence,
        tone: "good",
        icon: "★",
        title: L("Liberation", "解放"),
        headline: eventTitle(e, lang),
        message: "",
      });
    else if (e.kind === "GENERAL_WAR")
      card(e, {
        id: "event:" + e.sequence,
        tone: "alert",
        icon: "✖",
        title: L("World news", "世界ニュース"),
        headline: L("General war has broken out", "全面戦争が勃発"),
        message: L(
          "The peace bonus is lost, and independent countries lose economy every round.",
          "平和ボーナスは失われ、独立国は毎ラウンド経済力を失います。",
        ),
      });
    else if (e.kind === "SABOTAGE" || e.kind === "SPY_CAUGHT")
      card(e, {
        id: "event:" + e.sequence,
        tone: "alert",
        icon: "◎",
        title: L("Intelligence", "諜報"),
        headline: eventTitle(e, lang),
        message:
          e.kind === "SABOTAGE"
            ? L(
                "Who did it? Nobody has been told.",
                "誰の仕業？公表されていません。",
              )
            : "",
      });
    else if (e.category === "ROUND") {
      const top = standings(s.countries).slice(0, 3),
        final = e.round >= s.totalRounds;
      card(e, {
        id: "event:" + e.sequence,
        kind: "round",
        tone: "info",
        icon: "✦",
        title: final
          ? L("Final results", "最終結果")
          : L(`Round ${e.round} closed`, `ラウンド${e.round}終了`),
        headline: final
          ? L("The game is over", "ゲーム終了")
          : L("Round complete", "ラウンドを振り返りましょう"),
        message: "",
        lines: top.map(
          (c) =>
            `${c.place}. ${countryName(c.name, lang)} — ${c.vp} ${L("victory points", "勝利点")}`,
        ),
      });
    }
    for (const t of tensionNotices([e], lang, s.generalWar))
      cards.push({ ...t, spotlight: true });
  }
  return cards;
}
