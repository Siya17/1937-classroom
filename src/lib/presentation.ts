import { mobilizationCost } from "./decision";
import { INITIAL_COUNTRIES, Ideology } from "./gameEngine";
import {
  actionsLeft,
  allies,
  treatyProposalError,
  type Battle,
  type Country,
  type Effect,
  type State,
  type Event,
} from "./classroom";
import {
  ALLIES_FOR_BONUS,
  ATTACKS_PER_ROUND,
  BUILD_RULES,
  ORDERS_PER_ROUND,
  TENSION,
  TRADE_COST,
  WAR_COST,
  WAR_RESULT,
  allianceCost,
  occupiedActions,
  scoringBreakdown,
} from "./rules";
export type Lang = "en" | "ja";
export type Copy = { en: string; ja: string };
export const copy = (en: string, ja: string): Copy => ({ en, ja });
export function text(lang: Lang, c: Copy) {
  return c[lang];
}
export const RESOURCE_INFO = {
  econ: {
    ...copy("Economy", "経済力"),
    icon: "◈",
    meaning: copy(
      "Your capacity to produce goods and support development.",
      "生産や国の発展を支える力です。",
    ),
  },
  mil: {
    ...copy("Military strength", "軍事力"),
    icon: "⚑",
    meaning: copy(
      "Your ability to attack, defend, and support national power.",
      "攻撃、防衛、国の力を支える能力です。",
    ),
  },
  pol: {
    ...copy("Political power", "政治力"),
    icon: "▣",
    meaning: copy(
      "Your government’s ability to lead and win support.",
      "政府が国をまとめ、支持を得る力です。",
    ),
  },
  dip: {
    ...copy("Diplomatic influence", "外交力"),
    icon: "◎",
    meaning: copy(
      "Your ability to build relationships and reach agreements.",
      "他国との関係を築き、合意する力です。",
    ),
  },
  vp: {
    ...copy("Victory points", "勝利点"),
    icon: "✦",
    meaning: copy(
      "Your score. The highest total wins at the end.",
      "ゲームの得点です。最後に最も多い国が勝ちます。",
    ),
  },
};
export type Resource = keyof typeof RESOURCE_INFO;
export type ActionId =
  | "BUILD_ECON"
  | "BUILD_MIL"
  | "BUILD_POL"
  | "BUILD_DIP"
  | "TRADE"
  | "ALLIANCE"
  | "BREAK"
  | "SPY"
  | "WAR"
  | "SPECIAL"
  | "REBUILD"
  | "RESIST";
export type ActionPresentation = {
  id: ActionId;
  title: Copy;
  purpose: Copy;
  result: Copy;
  art: string;
  group: number;
  target: boolean;
};
export const ACTIONS: ActionPresentation[] = [
  {
    id: "BUILD_ECON",
    title: copy("Grow your economy", "経済を発展させる"),
    purpose: copy(
      "Invest in production and infrastructure.",
      "生産や交通基盤に投資します。",
    ),
    result: copy("Gain 1 or 2 economy.", "経済力を1または2獲得。"),
    art: "industry",
    group: 0,
    target: false,
  },
  {
    id: "BUILD_MIL",
    title: copy("Strengthen your military", "軍備を強化する"),
    purpose: copy(
      "Improve your country’s ability to defend and fight.",
      "自国の防衛と戦闘の能力を高めます。",
    ),
    result: copy("Gain 1 or 2 military strength.", "軍事力を1または2獲得。"),
    art: "army",
    group: 0,
    target: false,
  },
  {
    id: "BUILD_POL",
    title: copy("Strengthen your government", "政府の力を高める"),
    purpose: copy(
      "Build support and improve national coordination.",
      "国内の支持を集め、国をまとめます。",
    ),
    result: copy("Gain 1 or 2 political power.", "政治力を1または2獲得。"),
    art: "public",
    group: 0,
    target: false,
  },
  {
    id: "BUILD_DIP",
    title: copy("Build foreign relations", "外交関係を築く"),
    purpose: copy(
      "Invest in relationships with other countries.",
      "他国との関係を深めるために投資します。",
    ),
    result: copy("Gain 1 or 2 diplomatic influence.", "外交力を1または2獲得。"),
    art: "diplomacy",
    group: 0,
    target: false,
  },
  {
    id: "TRADE",
    title: copy("Offer a trade agreement", "貿易を提案する"),
    purpose: copy(
      "Ask another country to cooperate on trade.",
      "他国に貿易協力を提案します。",
    ),
    result: copy(
      "If accepted, both countries gain 1 economy. Between different groups, it also lowers world tension by 1.",
      "承認されると双方の経済力が1増加。異なるグループ間なら世界の緊張度も1下がります。",
    ),
    art: "trade",
    group: 1,
    target: true,
  },
  {
    id: "ALLIANCE",
    title: copy("Propose an alliance", "同盟を提案する"),
    purpose: copy(
      "Ask another country to become your ally.",
      "他国に同盟国になるよう提案します。",
    ),
    result: copy(
      "If accepted, both gain 1 political power and support each other in battle. Between different groups, it also lowers world tension by 1.",
      "承認されると双方の政治力が1増加し、戦闘で援軍を得ます。異なるグループ間なら世界の緊張度も1下がります。",
    ),
    art: "diplomacy",
    group: 1,
    target: true,
  },
  {
    id: "BREAK",
    title: copy("Leave an alliance", "同盟を解消する"),
    purpose: copy(
      "End an existing alliance before changing direction.",
      "方針を変えるために既存の同盟を解消します。",
    ),
    result: copy(
      `The alliance ends immediately. World tension rises by ${TENSION.allianceBroken}.`,
      `同盟はすぐに終了します。世界の緊張度が${TENSION.allianceBroken}上がります。`,
    ),
    art: "diplomacy",
    group: 2,
    target: true,
  },
  {
    id: "SPY",
    title: copy("Send an intelligence mission", "諜報活動を行う"),
    purpose: copy(
      "Try to weaken another country’s resources.",
      "他国の資源を減らすことを試みます。",
    ),
    result: copy(
      `40% chance of success. A random resource loses 1 unless already at zero, and the class sees what happened to it but not who did it. On the other 60% you lose up to 1 political power, your agents are named in public, and world tension rises by ${TENSION.spyCaught}.`,
      `40%で相手の資源1種類が1減少（下限0）。誰の仕業かは公表されません。残り60%では自国の政治力が最大1減少し、工作員が公になり、世界の緊張度が${TENSION.spyCaught}上がります。`,
    ),
    art: "army",
    group: 2,
    target: true,
  },
  {
    id: "WAR",
    title: copy("Launch an attack", "攻撃を行う"),
    purpose: copy(
      "Challenge another country in battle.",
      "他国と戦闘を行います。",
    ),
    result: copy(
      `Victory earns ${WAR_RESULT.victoryPoints} victory points and takes up to ${WAR_RESULT.loot} economy. Defeat strengthens the defender’s score. Each country can attack once a round, and any attack raises world tension.`,
      `勝利で勝利点${WAR_RESULT.victoryPoints}と経済力を最大${WAR_RESULT.loot}獲得。敗北すると相手が得点します。攻撃は1ラウンドに1回まで。攻撃すると世界の緊張度が上がります。`,
    ),
    art: "army",
    group: 2,
    target: true,
  },
  {
    id: "SPECIAL",
    title: copy("Use your national advantage", "国の特殊能力を使う"),
    purpose: copy(
      "Use your country’s special power once this game.",
      "このゲームで1回だけ、国の特殊能力を使えます。",
    ),
    result: copy(
      "Guaranteed effect. Read your country card for the benefit.",
      "確実に効果が発生。内容は国のカードで確認できます。",
    ),
    art: "public",
    group: 3,
    target: false,
  },
  {
    id: "REBUILD",
    title: copy("Rebuild your country", "国を復興する"),
    purpose: copy(
      "Restore strength while your country is occupied.",
      "占領中に国の力を回復します。",
    ),
    result: copy(
      "Gain 2 economy and 1 political power.",
      "経済力2と政治力1を獲得。",
    ),
    art: "transport",
    group: 0,
    target: false,
  },
  {
    id: "RESIST",
    title: copy("Work towards independence", "独立を目指す"),
    purpose: copy(
      "Organize resistance to occupation.",
      "占領からの独立に向けて抵抗を組織します。",
    ),
    result: copy(
      "50% chance of independence. Success restores economy and military strength to at least 3.",
      "50%で独立。成功すると経済力と軍事力が最低3になります。",
    ),
    art: "public",
    group: 2,
    target: false,
  },
];
const THEMES: Record<string, { title: Copy; art: string }[]> = {
  BUILD_ECON: [
    { title: copy("Expand the factories", "工場を拡張する"), art: "industry" },
    {
      title: copy("Connect the railway network", "鉄道網をつなぐ"),
      art: "transport",
    },
    {
      title: copy("Modernize agricultural trade", "農産物の流通を整える"),
      art: "trade",
    },
  ],
  BUILD_MIL: [
    { title: copy("Modernize the navy", "海軍を近代化する"), art: "navy" },
    { title: copy("Train air crews", "航空隊を訓練する"), art: "aviation" },
    {
      title: copy("Improve army equipment", "陸軍の装備を改善する"),
      art: "army",
    },
  ],
  BUILD_POL: [
    {
      title: copy("Organize a public campaign", "国民への説明会を開く"),
      art: "public",
    },
    {
      title: copy("Coordinate the government", "政府の連携を改善する"),
      art: "diplomacy",
    },
  ],
  BUILD_DIP: [
    {
      title: copy("Send a diplomatic mission", "外交使節を派遣する"),
      art: "diplomacy",
    },
    { title: copy("Host international talks", "国際会議を開く"), art: "trade" },
  ],
};
export function themeFor(id: string, country: string, round: number) {
  let list = THEMES[id];
  if (!list) return null;
  if (["Austria", "Czech"].includes(country))
    list = list.filter((t) => t.art !== "navy");
  const index = Math.max(
    0,
    INITIAL_COUNTRIES.findIndex((c) => c.name_en === country),
  );
  return list[(Math.max(1, round) - 1 + index) % list.length];
}
export function countryName(name: string, lang: Lang) {
  const d = INITIAL_COUNTRIES.find((c) => c.name_en === name);
  const aliases: Record<string, Copy> = {
    UK: copy("United Kingdom", "イギリス"),
    USA: copy("United States", "アメリカ"),
    USSR: copy("Soviet Union", "ソ連"),
    Czech: copy("Czechoslovakia", "チェコスロバキア"),
  };
  return d ? text(lang, aliases[name] ?? copy(d.name_en, d.name_ja)) : name;
}
/**
 * True when a country's second bonus is out of reach because the room is too
 * small: Liberal and Fascist countries need allies, and a room with too few
 * other countries cannot supply them.
 */
export function allyBonusOutOfReach(
  c: Pick<Country, "name">,
  s: Pick<State, "locked" | "countries">,
) {
  const ideology = INITIAL_COUNTRIES.find(
    (d) => d.name_en === c.name,
  )?.ideology;
  return (
    (ideology === Ideology.LIBERAL || ideology === Ideology.FASCIST) &&
    s.locked &&
    s.countries.length - 1 < ALLIES_FOR_BONUS
  );
}
export function goals(c: Pick<Country, "name">): {
  primary: Copy;
  secondary: Copy;
  suggestion: Copy;
  resource: Resource;
  target: number;
  practice: ActionId;
} {
  const ideology = INITIAL_COUNTRIES.find(
    (d) => d.name_en === c.name,
  )!.ideology;
  if (ideology === Ideology.FASCIST)
    return {
      primary: copy(
        "Reach 9 military strength for 1 extra victory point each round, or 10 for 2 extra.",
        "軍事力9で毎ラウンド勝利点1を追加。10以上なら2を追加。",
      ),
      secondary: copy(
        "Have 3 allies for 1 more victory point each round.",
        "同盟国が3か国あると毎ラウンド勝利点1を追加。",
      ),
      suggestion: copy(
        "Consider strengthening your military to work towards your scoring goal.",
        "得点目標に向けて軍備の強化を検討しましょう。",
      ),
      resource: "mil",
      target: 10,
      practice: "BUILD_MIL",
    };
  if (ideology === Ideology.LIBERAL)
    return {
      primary: copy(
        "Reach 9 economy for 1 extra victory point each round, or 10 for 2 extra.",
        "経済力9で毎ラウンド勝利点1を追加。10以上なら2を追加。",
      ),
      secondary: copy(
        "Have 3 allies for 1 more victory point each round.",
        "同盟国が3か国あると毎ラウンド勝利点1を追加。",
      ),
      suggestion: copy(
        "Consider growing your economy or negotiating trade.",
        "経済の発展や貿易交渉を検討しましょう。",
      ),
      resource: "econ",
      target: 10,
      practice: "BUILD_ECON",
    };
  if (ideology === Ideology.COMMUNIST)
    return {
      primary: copy(
        "Reach 8 political power for 1 extra victory point each round, or 9 for 2 extra.",
        "政治力8で毎ラウンド勝利点1を追加。9以上なら2を追加。",
      ),
      secondary: copy(
        "Keep military strength at 8 or more for 1 extra victory point.",
        "軍事力8以上で毎ラウンド勝利点1を追加。",
      ),
      suggestion: copy(
        "Consider building political power while keeping a strong military.",
        "軍事力を保ちながら政治力を高めることを検討しましょう。",
      ),
      resource: "pol",
      target: 9,
      practice: "BUILD_POL",
    };
  return {
    primary: copy(
      "Reach 8 economy AND 5 military strength for 2 extra victory points. Otherwise, 7 economy OR 4 military strength earns 1 extra.",
      "経済力8かつ軍事力5で勝利点2を追加。それ以外でも経済力7または軍事力4なら1を追加。",
    ),
    secondary: copy(
      "Reach 7 diplomatic influence for 1 more victory point each round.",
      "外交力7以上で毎ラウンド勝利点1を追加。",
    ),
    suggestion: copy(
      "Consider economic development, then balance military strength and foreign relations.",
      "経済を発展させ、軍事力と外交関係のバランスを考えましょう。",
    ),
    resource: "econ",
    target: 8,
    practice: "BUILD_ECON",
  };
}
export function costs(
  id: string,
  c: Country,
  target?: Country,
): Partial<Record<Resource, number>> {
  if (id === "SPECIAL" && mobilizationCost(c))
    return { econ: mobilizationCost(c) };
  if (BUILD_RULES[id])
    return { [BUILD_RULES[id].cost]: BUILD_RULES[id].amount };
  if (id === "TRADE") return { dip: TRADE_COST };
  if (id === "ALLIANCE")
    return { dip: target ? allianceCost(c.name, target.name) : 1 };
  if (id === "BREAK" || id === "RESIST") return { pol: 2 };
  if (id === "SPY") return { dip: 2 };
  if (id === "WAR") return { mil: WAR_COST.mil, pol: WAR_COST.pol };
  return {};
}
export function costText(id: string, c: Country, lang: Lang, target?: Country) {
  const entries = Object.entries(costs(id, c, target));
  let en = entries
      .map(([r, n]) => `${n} ${RESOURCE_INFO[r as Resource].en.toLowerCase()}`)
      .join(" and "),
    ja = entries
      .map(([r, n]) => `${RESOURCE_INFO[r as Resource].ja}${n}`)
      .join("と");
  if (id === "ALLIANCE" && !target) {
    en = "1 or 2 diplomatic influence";
    ja = "外交力1または2";
  }
  if (["TRADE", "ALLIANCE"].includes(id))
    return text(
      lang,
      copy(
        `Sending holds 1 team action until they answer; you get it back if they decline, you cancel, or the round ends. If accepted, both sides spend 1 action and ${en}.`,
        `送信すると返答まで1行動が確保されます（拒否・取消・ラウンド終了で戻ります）。承認されると双方が1行動と${ja}を消費。`,
      ),
    );
  return text(
    lang,
    entries.length
      ? copy(`Spend 1 team action and ${en}.`, `チームの1行動と${ja}を消費。`)
      : copy(
          "Spend 1 team action. No resources required.",
          "チームの1行動を使用。資源の消費はありません。",
        ),
  );
}
/** Why `c` cannot take action `id` right now ("" if it can). */
export function unavailable(
  s: State,
  c: Country,
  id: string,
  lang: Lang,
  target?: Country,
) {
  if (["FINISHED", "ARCHIVED"].includes(s.phase))
    return text(
      lang,
      copy(
        "This game has finished. Review the final victory points.",
        "このゲームは終了しました。最終的な勝利点を確認しましょう。",
      ),
    );
  if (s.phase !== "RUNNING")
    return text(
      lang,
      copy(
        "Wait for the teacher to start or resume the round.",
        "教員によるラウンドの開始・再開を待ってください。",
      ),
    );
  if (actionsLeft(s, c) <= 0) {
    if (c.used >= ORDERS_PER_ROUND)
      return text(
        lang,
        copy(
          "Your team has used both actions this round.",
          "チームはこのラウンドの2行動を使用しました。",
        ),
      );
    return heldText(s, c, lang);
  }
  if (c.master && !occupiedActions(c.name).includes(id))
    return text(
      lang,
      copy(
        "Your country is occupied. Choose Rebuild, Work towards independence, or offer a trade.",
        "占領中です。復興、独立に向けた行動、または貿易の提案を選んでください。",
      ),
    );
  if (!c.master && ["REBUILD", "RESIST"].includes(id))
    return text(
      lang,
      copy(
        "This action is only for an occupied country.",
        "この行動は占領中の国だけが使えます。",
      ),
    );
  // Occupied countries may still trade.
  if (target?.master && id !== "TRADE")
    return text(
      lang,
      copy(
        "This country is occupied. Choose an independent country.",
        "この国は占領中です。独立国を選んでください。",
      ),
    );
  if (id === "TRADE" || id === "ALLIANCE") {
    const error = target && treatyProposalError(s, c, target, id);
    return error ? friendlyError(error, lang) : "";
  }
  if (id === "SPECIAL" && c.special)
    return text(
      lang,
      copy(
        "Your national advantage has already been used.",
        "国の特殊能力は使用済みです。",
      ),
    );
  for (const [r, n] of Object.entries(costs(id, c, target)))
    if (c[r as Resource] < n!) {
      const info = RESOURCE_INFO[r as Resource];
      return text(
        lang,
        copy(
          `You need ${n} ${info.en}; you currently have ${c[r as Resource]}.`,
          `${info.ja}が${n}必要です。現在は${c[r as Resource]}です。`,
        ),
      );
    }
  if (id === "WAR" && (c.attacks ?? 0) >= ATTACKS_PER_ROUND)
    return text(
      lang,
      copy(
        "Your country has already attacked this round.",
        "自国はこのラウンドにすでに攻撃しました。",
      ),
    );
  if (target && id === "WAR" && allies(s, c.name).includes(target.name))
    return text(
      lang,
      copy(
        "Leave this alliance before attacking.",
        "攻撃する前に同盟を解消してください。",
      ),
    );
  if (id === "BREAK" && !allies(s, c.name).length)
    return text(
      lang,
      copy(
        "Your country has no alliances to leave.",
        "解消する同盟がありません。",
      ),
    );
  if (target && id === "BREAK" && !allies(s, c.name).includes(target.name))
    return text(
      lang,
      copy(
        "You do not have an alliance with this country.",
        "この国とは同盟していません。",
      ),
    );
  return "";
}
/** Countries `c` has offers out to, waiting for a reply. */
export function heldFor(s: Pick<State, "proposals">, c: Country) {
  return s.proposals
    .filter((p) => p.status === "PENDING" && p.from === c.name)
    .map((p) => p.to);
}
/** Why a team cannot act although it has not spent both actions. */
export function heldText(s: Pick<State, "proposals">, c: Country, lang: Lang) {
  const to = heldFor(s, c),
    en = to.map((n) => countryName(n, "en")).join(" and "),
    ja = to.map((n) => countryName(n, "ja")).join("と");
  return text(
    lang,
    to.length > 1
      ? copy(
          `Your actions are held by your offers to ${en}. Cancel one on the Diplomacy tab to use the action now.`,
          `${ja}への提案で行動が確保されています。使うには外交タブで提案を取り消してください。`,
        )
      : copy(
          `Your remaining action is held by your offer to ${en}. Cancel it on the Diplomacy tab to use the action now.`,
          `残りの行動は${ja}への提案で確保されています。使うには外交タブで提案を取り消してください。`,
        ),
  );
}
/** One line saying who won a battle, for history, notices and the projector. */
export function battleTitle(b: Battle, lang: Lang) {
  const a = (l: "en" | "ja") => countryName(b.attacker, l),
    d = (l: "en" | "ja") => countryName(b.defender, l);
  const line = b.won
    ? copy(
        `${a("en")} defeated ${d("en")} (${b.attack} to ${b.defense})`,
        `${a("ja")}が${d("ja")}に勝利（${b.attack}対${b.defense}）`,
      )
    : copy(
        `${d("en")} held off ${a("en")}'s attack (${b.defense} to ${b.attack})`,
        `${d("ja")}が${a("ja")}の攻撃を退けた（${b.defense}対${b.attack}）`,
      );
  const occupied = b.occupied
    ? copy(` — ${d("en")} is now occupied`, `。${d("ja")}は占領されました`)
    : copy("", "");
  return text(lang, copy(line.en + occupied.en, line.ja + occupied.ja));
}
/** What a lasting effect of a national advantage does, in plain words. */
export function effectText(e: Effect, lang: Lang) {
  const c =
    e.kind === "DEFENCE"
      ? copy(
          `+${e.amount} defense in battle until the end of round ${e.untilRound}.`,
          `ラウンド${e.untilRound}の終了まで、防衛戦で+${e.amount}。`,
        )
      : e.kind === "IGNORE_SUPPORT"
        ? copy(
            "Your next attack this round ignores the defender’s allied support.",
            "このラウンドの次の攻撃では、防衛側の同盟国の援軍を無効にします。",
          )
        : copy(
            "Gain +1 economy each time any trade is accepted this round.",
            "このラウンドの間、どの国の貿易が承認されても経済力+1。",
          );
  return text(lang, c);
}
export function eventTitle(e: Event, lang: Lang) {
  if (e.battle) return battleTitle(e.battle, lang);
  if (e.tribute)
    return text(
      lang,
      copy(
        "Tribute: " +
          e.tribute
            .map(
              (t) =>
                `${countryName(t.from, "en")} paid 1 economy to ${countryName(t.to, "en")}`,
            )
            .join("; "),
        "貢納：" +
          e.tribute
            .map(
              (t) =>
                `${countryName(t.from, "ja")}が${countryName(t.to, "ja")}に経済力1を支払いました`,
            )
            .join("。"),
      ),
    );
  if (e.kind === "LIBERATION" && e.target) {
    const freed = (l: "en" | "ja") => countryName(e.target!, l),
      by = (l: "en" | "ja") => countryName(e.actor!, l);
    return text(
      lang,
      e.actor
        ? copy(
            `${by("en")} liberated ${freed("en")}`,
            `${by("ja")}が${freed("ja")}を解放`,
          )
        : copy(`Liberated ${freed("en")}`, `${freed("ja")}を解放`),
    );
  }
  if (e.kind === "OIL" && e.target)
    return text(
      lang,
      copy(
        `Oil discovered in ${countryName(e.target, "en")}`,
        `${countryName(e.target, "ja")}で油田発見`,
      ),
    );
  // `upgradeState` fills in the team for events saved before it was recorded.
  const by = e.actor ? countryName(e.actor, lang) + " — " : "";
  if (e.command?.type === "ORDER" || e.command?.type === "PROPOSE") {
    const action = ACTIONS.find((a) => a.id === e.command?.action);
    if (action) return by + text(lang, action.title);
  }
  const responses: Record<string, Copy> = {
    ACCEPT: copy("Accepted an agreement", "合意を承認しました"),
    DECLINE: copy("Declined a proposal", "提案を拒否しました"),
    CANCEL: copy("Cancelled a proposal", "提案を取り消しました"),
  };
  if (e.command && responses[e.command.type])
    return by + text(lang, responses[e.command.type]);
  if (e.category === "GM")
    return (
      text(lang, copy("Teacher announcement", "教員からの連絡")) +
      (e.command?.reason ? " — " + e.command.reason : "")
    );
  return text(lang, e.message)
    .replace(/\bVP\b/g, text(lang, RESOURCE_INFO.vp))
    .replace(/\bEcon\b/g, text(lang, RESOURCE_INFO.econ))
    .replace(/\bMil\b/g, text(lang, RESOURCE_INFO.mil))
    .replace(/\bPol\b/g, text(lang, RESOURCE_INFO.pol))
    .replace(/\bDip\b/g, text(lang, RESOURCE_INFO.dip));
}
export { scoringBreakdown };

export function friendlyError(error: unknown, lang: Lang) {
  const e = error as {
    code?: string;
    params?: Record<string, string | number>;
  };
  const country = e.params?.country;
  const prefix =
    typeof country === "string" ? countryName(country, lang) + " · " : "";
  if (e.code === "NO_GAIN")
    return text(
      lang,
      copy(
        "This decision now gives no benefit. Review the cost and confirm again.",
        "効果がなくなりました。費用を確認して再度確定してください。",
      ),
    );
  if (e.code === "INSUFFICIENT_RESOURCE") {
    const p = e.params ?? {},
      r = RESOURCE_INFO[p.resource as Resource];
    if (prefix)
      return (
        prefix +
        text(
          lang,
          copy(
            `Needs ${p.required} ${r?.en.toLowerCase() ?? "resources"} (has ${p.current}).`,
            `${r?.ja ?? "資源"}が${p.required}必要です（現在${p.current}）。`,
          ),
        )
      );
    return text(
      lang,
      copy(
        `You need ${p.required} ${r?.en ?? "resources"}; you currently have ${p.current}.`,
        `${r?.ja ?? "資源"}が${p.required}必要です。現在は${p.current}です。`,
      ),
    );
  }
  if (e.code === "NO_ACTIONS" && prefix) {
    return (
      prefix +
      text(
        lang,
        copy(
          "No team actions left this round.",
          "このラウンドの残り行動はありません。",
        ),
      )
    );
  }
  const messages: Record<string, Copy> = {
    COUNTRY_OCCUPIED: copy("This country is occupied.", "この国は占領中です。"),
    TRADE_DONE: copy(
      "These countries have already traded this round.",
      "この2か国はこのラウンドですでに貿易しています。",
    ),
    ALREADY_ALLIED: copy(
      "These countries are already allies.",
      "この2か国はすでに同盟国です。",
    ),
    ALLY_LIMIT: copy(
      "A country can have at most 3 allies.",
      "同盟国は最大3か国です。",
    ),
    PROPOSAL_PENDING: copy(
      "An offer is already waiting for a reply.",
      "返答待ちの提案があります。",
    ),
    NO_ACTIONS: copy(
      "Your team has used both actions this round.",
      "チームはこのラウンドの2行動を使用しました。",
    ),
    ACTIONS_HELD: copy(
      "Your remaining actions are held by offers waiting for a reply. Cancel an offer on the Diplomacy tab to free an action.",
      "残りの行動は返答待ちの提案で確保されています。外交タブで提案を取り消すと行動が戻ります。",
    ),
    STALE_ROUND: copy(
      "The round has changed. Review your decision again.",
      "ラウンドが変わりました。行動をもう一度確認してください。",
    ),
    ROUND_CLOSED: copy(
      "This round is not accepting actions. Wait for your teacher.",
      "現在は行動を受け付けていません。教員の進行を待ってください。",
    ),
    SPECIAL_USED: copy(
      "Your national advantage has already been used.",
      "国の特殊能力は使用済みです。",
    ),
    ACTION_UNAVAILABLE: copy(
      "This decision is no longer available. Check the countries, resources, and remaining team actions.",
      "この行動は現在選べません。対象国、資源、残り行動を確認してください。",
    ),
  };
  return (
    prefix +
    text(
      lang,
      messages[e.code ?? ""] ??
        copy(
          "We could not complete this request. Check your connection, or return to the home page to rejoin your team.",
          "操作を完了できませんでした。接続を確認するか、ホーム画面からチームに再参加してください。",
        ),
    )
  );
}

export function readable(copy: Copy): Copy {
  return {
    en: copy.en
      .replace(/\bMil\b/g, "military strength")
      .replace(/\bEcon\b/g, "economy")
      .replace(/\bPol\b/g, "political power")
      .replace(/\bDip\b/g, "diplomatic influence")
      .replace(/\bVP\b/g, "victory points")
      .replace(/\bMilitary(?! strength)\b/g, "Military strength")
      .replace(/\bPolitics\b/g, "Political power")
      .replace(/\bDiplomacy\b/g, "Diplomatic influence"),
    ja: copy.ja
      .replace(/軍事(?!力)/g, "軍事力")
      .replace(/経済(?!力)/g, "経済力")
      .replace(/政治(?!力)/g, "政治力")
      .replace(/外交(?!力)/g, "外交力"),
  };
}

/** Select one translation from a bilingual server message. */
export function localizeError(message: string, lang: Lang) {
  const at = message.indexOf(" / ");
  if (at < 0) return message;
  return lang === "en" ? message.slice(0, at) : message.slice(at + 3);
}
