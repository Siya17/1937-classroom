import { fixedGains } from "./decision";
import type { Command, Country, Event, Proposal } from "./classroom";
import { INITIAL_COUNTRIES } from "./gameEngine";
import { BUILD_RULES, WAR_RESULT } from "./rules";
import {
  ACTIONS,
  RESOURCE_INFO,
  copy,
  countryName,
  text,
  type Lang,
  type Resource,
} from "./presentation";

export type Tone = "good" | "bad" | "info" | "alert";
/** A result to show a team, ready for a pop-up card. */
export type Outcome = {
  /** Big centre card (true) or a small corner card. */
  spotlight: boolean;
  tone: Tone;
  icon: string;
  title: string;
  headline: string;
  lines: string[];
};

const ORDER_OF: Resource[] = ["econ", "mil", "pol", "dip", "vp"];
type Snapshot = Pick<Country, Resource | "master">;

/** "Economy 6 → 8" for every resource (and victory points) that changed. */
export function changeLines(before: Snapshot, after: Snapshot, lang: Lang) {
  return ORDER_OF.filter((r) => before[r] !== after[r]).map(
    (r) => `${text(lang, RESOURCE_INFO[r])} ${before[r]} → ${after[r]}`,
  );
}
/** A country's change across several events: first "before", last "after". */
export function netChange(events: Event[], country: string) {
  let before: Country | undefined, after: Country | undefined;
  for (const e of events)
    for (const c of e.changes ?? [])
      if (c.country === country) {
        before ??= c.before;
        after = c.after;
      }
  return before && after ? { before, after } : null;
}
/** "World tension 3 → 5", when these events moved it. */
export function tensionLine(events: Event[], lang: Lang) {
  const moved = events.filter((e) => e.tension);
  if (!moved.length) return null;
  const from = moved[0].tension!.before,
    to = moved.at(-1)!.tension!.after;
  return from === to
    ? null
    : text(lang, copy("World tension", "世界の緊張度")) + ` ${from} → ${to}`;
}

/**
 * What a team's own command did, in plain words. `events` are the events the
 * command created, as the server returned them to this team.
 */
export function describeOutcome(
  command: Command,
  events: Event[],
  me: string,
  lang: Lang,
  /** The room's offers, so an acceptance can say what was agreed. */
  proposals: Pick<Proposal, "id" | "kind">[] = [],
): Outcome {
  const L = (en: string, ja: string) => text(lang, copy(en, ja)),
    name = (n: string) => countryName(n, lang),
    mine = netChange(events, me),
    myLines = mine ? changeLines(mine.before, mine.after, lang) : [],
    tension = tensionLine(events, lang),
    war = events.some((e) => e.kind === "GENERAL_WAR")
      ? [
          L(
            "General war has broken out! Independent countries now lose economy every round, and the peace bonus is gone.",
            "全面戦争が勃発しました。独立国は毎ラウンド経済力を失い、平和ボーナスはなくなりました。",
          ),
        ]
      : [],
    extra = [...(tension ? [tension] : []), ...war],
    action = ACTIONS.find((a) => a.id === command.action),
    target = command.target;
  const result = (
    tone: Tone,
    icon: string,
    headline: string,
    lines: string[],
    spotlight = true,
  ): Outcome => ({
    spotlight,
    tone,
    icon,
    title: action
      ? text(lang, action.title)
      : L("Your decision", "あなたの行動"),
    headline,
    lines: [...lines, ...extra],
  });
  if (!events.length)
    return result(
      "info",
      "✓",
      L("Update recorded", "操作を記録しました"),
      [],
      false,
    );

  if (command.type === "PROPOSE")
    return {
      ...result(
        "info",
        "✉",
        L(
          `Proposal sent to ${countryName(target ?? "", "en")}`,
          `${countryName(target ?? "", "ja")}に提案を送りました`,
        ),
        [
          L(
            "It holds 1 of your team actions until they answer. Nothing else is spent until they accept.",
            "返答があるまでチームの1行動が確保されます。承認されるまで他には何も消費しません。",
          ),
        ],
        false,
      ),
      title: L("Proposal sent", "提案を送信"),
    };
  if (command.type === "DECLINE")
    return {
      ...result(
        "info",
        "✓",
        L("You declined the proposal", "提案を拒否しました"),
        [L("Nothing was spent.", "何も消費していません。")],
        false,
      ),
      title: L("Proposal declined", "提案を拒否"),
    };
  if (command.type === "CANCEL")
    return {
      ...result(
        "info",
        "✓",
        L("Your proposal was cancelled", "提案を取り消しました"),
        [
          L(
            "The team action it held is free again.",
            "確保されていた行動が戻りました。",
          ),
        ],
        false,
      ),
      title: L("Proposal cancelled", "提案を取り消し"),
    };
  if (command.type === "ACCEPT") {
    const kind = proposals.find((p) => p.id === command.proposalId)?.kind;
    return {
      ...result(
        "good",
        "✓",
        kind === "ALLIANCE"
          ? L(
              "Alliance formed: both countries gain 1 political power",
              "同盟成立：双方の政治力が1増加",
            )
          : kind === "TRADE"
            ? L(
                "Trade agreed: both countries gain 1 economy",
                "貿易成立：双方の経済力が1増加",
              )
            : L("Agreement signed", "合意が成立しました"),
        myLines,
      ),
      title: L("Agreement signed", "合意成立"),
    };
  }

  const build = command.action ? BUILD_RULES[command.action] : undefined;
  if (build && mine) {
    const gain = mine.after[build.gain] - mine.before[build.gain],
      roll = events.find((e) => e.draws.length)?.draws[0],
      full = roll !== undefined && roll >= build.threshold,
      resource = RESOURCE_INFO[build.gain];
    return result(
      full ? "good" : "info",
      full ? "★" : "✓",
      full
        ? L(
            `Success: +${gain} ${resource.en.toLowerCase()}`,
            `成功：${resource.ja}+${gain}`,
          )
        : L(`+${gain} ${resource.en.toLowerCase()}`, `${resource.ja}+${gain}`),
      [
        ...(roll !== undefined
          ? [
              L(
                `Die roll ${roll} on a 10-sided die (${build.threshold} or more gives +2).`,
                `10面サイコロの目は${roll}（${build.threshold}以上で+2）。`,
              ),
            ]
          : []),
        ...myLines,
      ],
    );
  }

  const battle = events.find((e) => e.battle)?.battle;
  if (command.action === "WAR" && battle) {
    const them = netChange(events, battle.defender),
      dice = events.find((e) => e.battle)!.draws,
      liberated = events.flatMap((e) =>
        e.kind === "LIBERATION" && e.target ? [e.target] : [],
      );
    return result(
      battle.won ? "good" : "bad",
      "⚔",
      battle.won
        ? L(
            `Victory! ${battle.attack} to ${battle.defense}`,
            `勝利！${battle.attack}対${battle.defense}`,
          )
        : L(
            `Defeat: ${countryName(battle.defender, "en")} held, ${battle.defense} to ${battle.attack}`,
            `敗北：${countryName(battle.defender, "ja")}が防衛（${battle.defense}対${battle.attack}）`,
          ),
      [
        ...(dice.length === 2
          ? [
              L(
                `Dice: you rolled ${dice[0]}, ${countryName(battle.defender, "en")} rolled ${dice[1]}. A tie goes to the defender.`,
                `サイコロ：あなた${dice[0]}、${countryName(battle.defender, "ja")}${dice[1]}。同点は防衛側の勝ち。`,
              ),
            ]
          : []),
        ...myLines,
        ...(them
          ? [
              name(battle.defender) +
                ": " +
                changeLines(them.before, them.after, lang).join(" · "),
            ]
          : []),
        ...(battle.won
          ? []
          : [
              L(
                `${countryName(battle.defender, "en")} gains ${WAR_RESULT.defenderPoints} victory points.`,
                `${countryName(battle.defender, "ja")}が勝利点${WAR_RESULT.defenderPoints}を獲得。`,
              ),
            ]),
        ...(battle.occupied
          ? [
              L(
                `${countryName(battle.defender, "en")} is now occupied by your country.`,
                `${countryName(battle.defender, "ja")}は自国の占領下になりました。`,
              ),
            ]
          : []),
        ...liberated.map((n) =>
          L(
            `You liberated ${countryName(n, "en")}: +${WAR_RESULT.liberationPoints} victory points.`,
            `${countryName(n, "ja")}を解放：勝利点+${WAR_RESULT.liberationPoints}。`,
          ),
        ),
      ],
    );
  }

  if (command.action === "SPY") {
    const caught = events.find((e) => e.kind === "SPY_CAUGHT"),
      hit = events.find((e) => e.kind === "SABOTAGE");
    if (caught)
      return result(
        "bad",
        "✖",
        L("Your agents were caught", "工作員が摘発されました"),
        [
          L(
            "The whole class has been told who sent them.",
            "誰が送り込んだかがクラス全体に公表されました。",
          ),
          ...myLines,
        ],
      );
    const lost = hit?.changes?.[0];
    return result("good", "◎", L("Sabotage succeeded", "破壊工作に成功"), [
      ...(lost
        ? [
            name(lost.country) +
              ": " +
              changeLines(lost.before, lost.after, lang).join(" · "),
          ]
        : [
            L(
              "The selected resource was already at zero. No loss.",
              "対象の資源はすでに0で、損失はありません。",
            ),
          ]),
      L(
        "The class sees what happened to the target, but not who did it.",
        "クラスには被害だけが伝わり、誰の仕業かは伝わりません。",
      ),
      ...myLines,
    ]);
  }

  if (command.action === "SPECIAL") {
    const d = INITIAL_COUNTRIES.find((c) => c.name_en === me);
    return result(
      "good",
      "★",
      L(
        `National advantage used: ${d?.special_title_en ?? ""}`,
        `特殊能力を使用：${d?.special_title_ja ?? ""}`,
      ),
      [
        ...(d && mine && !fixedGains(mine.before, "SPECIAL")
          ? [text(lang, copy(d.special_desc_en, d.special_desc_ja))]
          : []),
        ...myLines,
      ],
    );
  }
  if (command.action === "RESIST") {
    const free = mine && mine.before.master && !mine.after.master;
    return result(
      free ? "good" : "bad",
      free ? "★" : "✖",
      free
        ? L(
            "Independence! Your country is free again",
            "独立！自国が再び独立しました",
          )
        : L("The resistance failed this time", "今回の抵抗は失敗しました"),
      myLines,
    );
  }
  if (command.action === "BREAK" && target)
    return result(
      "info",
      "✓",
      L(
        `You left your alliance with ${countryName(target, "en")}`,
        `${countryName(target, "ja")}との同盟を解消しました`,
      ),
      myLines,
    );
  return result(
    "good",
    "✓",
    action ? text(lang, action.title) : L("Done", "完了"),
    myLines,
  );
}
