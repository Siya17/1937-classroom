import {
  development,
  fixedGains,
  mobilizationCost,
  noBenefit,
  emptyTrade,
  SPY_THRESHOLD,
  RESIST_THRESHOLD,
} from "./decision";
import {
  ATTACKS_PER_ROUND,
  TENSION,
  TRADE_COST,
  ORDERS_PER_ROUND,
  WAR_COST,
  WAR_RESULT,
  allianceCost,
  battleStrength,
  crossBloc,
  occupiedActions,
  peaceBonus,
  scoringBreakdown,
  RuleError,
  type EffectKind,
} from "./rules";
import {
  INITIAL_COUNTRIES,
  EVENT_DECK,
  Ideology,
  type ResourceType,
} from "./gameEngine";
export type Phase =
  "LOBBY" | "RUNNING" | "PAUSED" | "BETWEEN_ROUNDS" | "FINISHED" | "ARCHIVED";
export type Localized = { en: string; ja: string };
export type Country = {
  name: string;
  econ: number;
  mil: number;
  pol: number;
  dip: number;
  vp: number;
  used: number;
  special: boolean;
  master: string | null;
  /** Attacks made this round. Absent in games saved before Rules v3. */
  attacks?: number;
};
/** A lasting effect of a national advantage. It is active up to the end of `untilRound`. */
export type Effect = {
  country: string;
  kind: EffectKind;
  amount: number;
  untilRound: number;
};
export type Proposal = {
  id: string;
  from: string;
  to: string;
  kind: "TRADE" | "ALLIANCE";
  round: number;
  status: "PENDING" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "EXPIRED";
  /**
   * The country whose occupation cancelled this offer. Absent when a team
   * cancelled its own offer, and on offers cancelled before this was recorded.
   */
  endedByOccupation?: string;
};
export type Event = {
  sequence: number;
  round: number;
  at: number;
  category: string;
  message: Localized;
  draws: number[];
  worldDraw?: { code: string; choices: number };
  ongoingPenalty?: boolean;
  command?: Command;
  changes?: {
    country: string;
    before: Country;
    after: Country;
    estimate?: [number, number];
  }[];
  /** When set, only these countries (and the teacher) may see the event. */
  visibleTo?: string[];
  /**
   * Marks developments clients react to, and `target` the country they
   * happened to: the one liberated, or the one that found oil.
   */
  kind?:
    | "SABOTAGE"
    | "SPY_CAUGHT"
    | "GENERAL_WAR"
    | "TRIBUTE"
    | "LIBERATION"
    | "OIL";
  target?: string;
  /** World tension before and after, when this event moved it. */
  tension?: { before: number; after: number };
  /** The country whose team gave the command. Never set on an event that must not name it. */
  actor?: string;
  /** A decided battle, so screens can say who won without parsing the message. */
  battle?: Battle;
  /** Who paid tribute to whom when a round closed. */
  tribute?: { from: string; to: string }[];
};
export type Battle = {
  attacker: string;
  defender: string;
  /** Totals including the dice. */
  attack: number;
  defense: number;
  /** True when the attacker won. */
  won: boolean;
  /** True when the defender was occupied by this battle. */
  occupied: boolean;
  /** Countries whose alliance with the defender ended because it was occupied. */
  endedAlliances: string[];
};
export type Summary = {
  round: number;
  at: number;
  scores: Record<string, number>;
  resources: Record<string, Country>;
  /** World tension when the round closed. Absent in games saved before Rules v3. */
  tension?: number;
};
export type State = {
  rulesVersion: "classroom-v4";
  phase: Phase;
  round: number;
  totalRounds: number;
  duration: number;
  /** Absent on existing rooms, which remain teacher-paced. */
  automatic?: boolean;
  /** One-shot hold on the next automatic recap. */
  pauseAfterRound?: boolean;
  /** Late arrivals may take seats, but the participating countries stay fixed. */
  lateJoining?: boolean;
  /** Retain the original settings for a rematch when the teacher ends early. */
  plannedRounds?: number;
  deadline: number | null;
  remaining: number;
  locked: boolean;
  countries: Country[];
  alliances: [string, string][];
  proposals: Proposal[];
  events: Event[];
  summaries: Summary[];
  event: string | null;
  /** Missing on rooms already running before the deck was introduced. */
  usedEvents?: string[];
  /** 0 to 10, shared by every team. */
  tension: number;
  /** Set once tension has reached the top; it stays set. */
  generalWar: boolean;
  effects: Effect[];
};
export type Command = {
  type: string;
  confirmNoGain?: boolean;
  action?: string;
  target?: string;
  proposalId?: string;
  resource?: string;
  delta?: number;
  reason?: string;
  round?: number;
};
export const RESOURCES: ResourceType[] = ["econ", "mil", "pol", "dip"];
const RESOURCE_NAMES: Record<ResourceType, Localized> = {
  econ: { en: "Economy", ja: "経済力" },
  mil: { en: "Military strength", ja: "軍事力" },
  pol: { en: "Political power", ja: "政治力" },
  dip: { en: "Diplomatic influence", ja: "外交力" },
};
export const ORDERS = [
  ["BUILD_ECON", "Industry", "産業育成", "2 Dip → +1/+2 Econ · 70% full"],
  ["BUILD_MIL", "Rearmament", "軍備拡張", "2 Econ → +1/+2 Mil · 70% full"],
  ["BUILD_POL", "Rally", "国民結集", "2 Mil → +1/+2 Pol · 60% full"],
  ["BUILD_DIP", "Diplomatic corps", "外交工作", "2 Pol → +1/+2 Dip · 60% full"],
  [
    "TRADE",
    "Propose trade",
    "通商提案",
    "Mutual acceptance: 1 order + 1 Dip each → +1 Econ each",
  ],
  [
    "ALLIANCE",
    "Propose alliance",
    "同盟提案",
    "Mutual acceptance: 1 order + 1~2 Dip each → +1 Pol each · max 3 allies",
  ],
  ["BREAK", "Break alliance", "同盟破棄", "1 order + 2 Pol · guaranteed"],
  [
    "SPY",
    "Sabotage",
    "破壊工作",
    "2 Dip · 40%: target −1 random resource; fail: −1 Pol",
  ],
  [
    "WAR",
    "Attack",
    "軍事侵攻",
    "2 Mil + 1 Pol · post-cost Mil + d6 + allies (max +4)",
  ],
  ["SPECIAL", "Special power", "国家特殊能力", "Once per game · 1 order"],
  ["REBUILD", "Rebuild", "復興", "Occupied only · +2 Econ and +1 Pol"],
  [
    "RESIST",
    "Resist occupation",
    "抵抗運動",
    "Occupied only · 2 Pol · 50% independence",
  ],
] as const;
export const CLASSROOM = {
  rounds: 9,
  opening: 360,
  duration: 330,
  recap: 15,
} as const;
export function classroomPreset(): State {
  return {
    ...initialState(CLASSROOM.rounds, CLASSROOM.duration),
    automatic: true,
    remaining: CLASSROOM.opening,
  };
}
export function initialState(totalRounds = 9, duration = 420): State {
  return {
    rulesVersion: "classroom-v4",
    phase: "LOBBY",
    round: 0,
    totalRounds,
    duration,
    deadline: null,
    remaining: duration,
    locked: false,
    countries: INITIAL_COUNTRIES.map((c) => ({
      name: c.name_en,
      econ: c.econ,
      mil: c.mil,
      pol: c.pol,
      dip: c.dip,
      vp: 0,
      used: 0,
      special: false,
      master: null,
      attacks: 0,
    })),
    alliances: [],
    proposals: [],
    events: [],
    summaries: [],
    event: null,
    usedEvents: [],
    tension: TENSION.start,
    generalWar: false,
    effects: [],
  };
}
/** How older saved games worded these events; see `upgradeState`. */
const LIBERATED = "Liberated ",
  OIL_FOUND = "Oil discovered: ",
  BATTLE = "Battle: ";
/** Commands a team gives; their events name the team in `actor`. */
const TEAM_COMMANDS = ["ORDER", "PROPOSE", "ACCEPT", "DECLINE", "CANCEL"];
/**
 * Brings a saved game up to the current rules. Games saved under Rules v2 have
 * no tension, effects or attack counts; they take the starting values and
 * carry on under the new rules from their next command. Rules v4 needs no
 * new defaults: held actions are counted from pending offers.
 *
 * Liberations and oil finds were once told apart only by their English
 * wording, and events from before Rules v4 name the acting team only in it
 * ("Germany: Industry", "Battle: Germany 9 vs Poland 7"). Older events get
 * their `kind` and `actor` here, so nothing else reads the text.
 */
export function upgradeState(s: State): State {
  s.rulesVersion = "classroom-v4";
  if (s.phase === "LOBBY") s.usedEvents ??= [];
  s.tension ??= TENSION.start;
  s.generalWar ??= false;
  s.effects ??= [];
  for (const c of s.countries) c.attacks ??= 0;
  const playing = new Set(s.countries.map((c) => c.name));
  for (const e of s.events) {
    const text = e.message.en,
      plain = !e.kind;
    if (
      plain &&
      e.category === "WAR" &&
      !e.battle &&
      text.startsWith(LIBERATED)
    ) {
      e.kind = "LIBERATION";
      e.target = text.slice(LIBERATED.length);
    } else if (plain && e.category === "EVENT" && text.startsWith(OIL_FOUND)) {
      e.kind = "OIL";
      e.target = text.slice(OIL_FOUND.length);
    }
    // An event that must not name its team (a successful spy's public
    // sabotage, a caught spy) carries no command, so it never gets one here.
    // A liberation's message names the country freed, not the attacker.
    if (
      !e.actor &&
      e.kind !== "LIBERATION" &&
      e.command &&
      TEAM_COMMANDS.includes(e.command.type)
    ) {
      const named = text.startsWith(BATTLE)
        ? text.slice(BATTLE.length).split(" ")[0]
        : text.split(":")[0];
      if (playing.has(named)) e.actor = named;
    }
  }
  return s;
}
/** Effects that are still in force this round. */
export function activeEffects(
  s: Pick<State, "effects" | "round">,
  country: string,
  kind: EffectKind,
) {
  return (s.effects ?? []).filter(
    (e) => e.country === country && e.kind === kind && e.untilRound >= s.round,
  );
}
/** Extra defence a country has from its fortifications this round. */
export function defenceBonus(
  s: Pick<State, "effects" | "round">,
  country: string,
) {
  return activeEffects(s, country, "DEFENCE").reduce((n, e) => n + e.amount, 0);
}
function requireRule(
  ok: unknown,
  message: string,
  code = "ACTION_UNAVAILABLE",
  params: Record<string, string | number> = {},
): asserts ok {
  if (!ok) throw new RuleError(message, code, params);
}
function capResource(value: number) {
  return Math.max(0, Math.min(15, value));
}
function mod(c: Country, r: ResourceType, n: number) {
  c[r] = capResource(c[r] + n);
}
function cost(c: Country, r: ResourceType, n: number) {
  if (c[r] < n)
    throw new RuleError(
      `Insufficient ${r}: need ${n} / 資源不足`,
      "INSUFFICIENT_RESOURCE",
      { resource: r, required: n, current: c[r] },
    );
  mod(c, r, -n);
}
/**
 * Actions held by a country's offers that are waiting for a reply. Pending
 * offers always belong to the open round: they expire when it closes.
 */
export function heldActions(s: Pick<State, "proposals">, name: string) {
  return s.proposals.filter((p) => p.status === "PENDING" && p.from === name)
    .length;
}
/** Actions a country can still spend this round, after its held offers. */
export function actionsLeft(s: Pick<State, "proposals">, c: Country) {
  return Math.max(0, ORDERS_PER_ROUND - c.used - heldActions(s, c.name));
}
/**
 * The error for a country with no free action, or undefined if it has one.
 * `named` puts the country in the error, for checks that involve two teams.
 */
function noActionError(s: State, c: Country, named = false) {
  if (actionsLeft(s, c) > 0) return undefined;
  const params: Record<string, string> = named ? { country: c.name } : {};
  return c.used < ORDERS_PER_ROUND
    ? new RuleError(
        "Your remaining actions are held by your offers / 残りの行動は提案で確保されています",
        "ACTIONS_HELD",
        params,
      )
    : new RuleError(
        "No orders remaining / 行動回数の上限です",
        "NO_ACTIONS",
        params,
      );
}
function order(s: State, c: Country) {
  const problem = noActionError(s, c);
  if (problem) throw problem;
  c.used++;
}
export function allies(s: State, name: string) {
  return s.alliances
    .filter((p) => p.includes(name))
    .map((p) => p.find((n) => n !== name)!);
}
function independent(c: Country) {
  requireRule(!c.master, "Country is occupied / 占領中です");
}
/**
 * Ends an occupied country's alliances and its pending alliance offers, and
 * returns its former allies. Trade offers stay open: occupied countries may
 * still trade.
 */
function cancelTreaties(s: State, name: string) {
  const ended = allies(s, name);
  s.alliances = s.alliances.filter((p) => !p.includes(name));
  s.proposals
    .filter(
      (p) =>
        p.status === "PENDING" &&
        p.kind === "ALLIANCE" &&
        (p.from === name || p.to === name),
    )
    .forEach((p) => {
      p.status = "CANCELLED";
      // So each side can be told why, rather than guessing from who is
      // occupied when it looks.
      p.endedByOccupation = name;
    });
  return ended;
}
function free(c: Country) {
  c.master = null;
  c.econ = Math.max(3, c.econ);
  c.mil = Math.max(3, c.mil);
}
export function score(c: Country, s: State) {
  return scoringBreakdown(c, allies(s, c.name).length).total;
}
function tributeTransfers(s: State) {
  const transfers = new Map<string, number>();
  for (const c of s.countries)
    if (c.master && c.econ > 1) {
      transfers.set(c.name, (transfers.get(c.name) ?? 0) - 1);
      transfers.set(c.master, (transfers.get(c.master) ?? 0) + 1);
    }
  return transfers;
}
export function projectedPeace(c: Country, s: State) {
  return !c.master && s.round >= s.totalRounds
    ? peaceBonus(s.tension, s.generalWar)
    : 0;
}
export function projectedRoundScore(c: Country, s: State) {
  const econ = capResource(c.econ + (tributeTransfers(s).get(c.name) ?? 0));
  return score({ ...c, econ }, s) + projectedPeace(c, s);
}
export function stoppedBetweenRounds(s: State) {
  return s.phase === "BETWEEN_ROUNDS" && s.deadline === null;
}

export function canDeleteGame(s: State) {
  return (
    ["LOBBY", "PAUSED", "FINISHED", "ARCHIVED"].includes(s.phase) ||
    stoppedBetweenRounds(s)
  );
}

export function canJoin(s: State, now: number) {
  if (s.phase === "LOBBY") return !s.locked;
  return (
    !!s.lateJoining &&
    ["RUNNING", "PAUSED", "BETWEEN_ROUNDS"].includes(s.phase) &&
    (s.deadline === null || now < s.deadline)
  );
}

export function closeRound(s: State, now: number) {
  if (s.phase !== "RUNNING" && s.phase !== "PAUSED") return;
  s.proposals
    .filter((p) => p.status === "PENDING")
    .forEach((p) => (p.status = "EXPIRED"));
  const transfers = tributeTransfers(s);
  const payers = s.countries.filter((c) => c.master && c.econ > 1);
  const beforeTribute = s.countries.map((c) => ({ ...c }));
  for (const c of s.countries) mod(c, "econ", transfers.get(c.name) ?? 0);
  // Tribute is announced, so an occupied team can see where its economy went.
  if (payers.length) {
    const pairs = payers.map((c) => ({ from: c.name, to: c.master! }));
    s.events.push({
      sequence: s.events.length + 1,
      round: s.round,
      at: now,
      category: "EVENT",
      kind: "TRIBUTE",
      message: {
        en:
          "Tribute: " +
          pairs.map((p) => `${p.from} paid 1 economy to ${p.to}`).join("; "),
        ja:
          "貢納: " +
          pairs
            .map((p) => `${p.from}が${p.to}に経済力1を支払いました`)
            .join("。"),
      },
      draws: [],
      tribute: pairs,
      changes: s.countries.flatMap((c) => {
        const before = beforeTribute.find((b) => b.name === c.name)!;
        return before.econ !== c.econ
          ? [{ country: c.name, before, after: { ...c } }]
          : [];
      }),
    });
  }
  const scores: Record<string, number> = {};
  for (const c of s.countries) {
    scores[c.name] = score(c, s);
    c.vp += scores[c.name];
  }
  s.summaries.push({
    round: s.round,
    at: now,
    scores,
    tension: s.tension,
    resources: Object.fromEntries(s.countries.map((c) => [c.name, { ...c }])),
  });
  s.phase = s.round >= s.totalRounds ? "FINISHED" : "BETWEEN_ROUNDS";
  const recap = s.automatic && s.phase === "BETWEEN_ROUNDS";
  s.deadline =
    recap && !s.pauseAfterRound ? now + CLASSROOM.recap * 1000 : null;
  s.remaining = recap ? CLASSROOM.recap : 0;
  delete s.pauseAfterRound;
  if (s.phase === "FINISHED") finishGame(s, now);
  s.events.push({
    sequence: s.events.length + 1,
    round: s.round,
    at: now,
    category: "ROUND",
    message: {
      en: "Round closed. Review the scoring summary.",
      ja: "ラウンド終了。得点を確認してください。",
    },
    draws: [],
  });
}

// The round is already scored. Apply only the end-of-game bonus, once.
function finishGame(s: State, now: number) {
  const last = s.summaries.at(-1);
  requireRule(last && last.round === s.round, "No scored round");
  if (s.totalRounds > s.round) s.plannedRounds = s.totalRounds;
  s.totalRounds = s.round;
  s.phase = "FINISHED";
  s.deadline = null;
  s.remaining = 0;
  delete s.lateJoining;
  const peace = peaceBonus(last.tension ?? s.tension, s.generalWar);
  for (const c of s.countries) {
    if (last.resources[c.name].master) continue;
    c.vp += peace;
    last.scores[c.name] += peace;
    last.resources[c.name].vp += peace;
  }
  s.events.push({
    sequence: s.events.length + 1,
    round: s.round,
    at: now,
    category: "EVENT",
    message: peace
      ? {
          en: `Peace held at world tension ${s.tension}: every independent country earns ${peace} victory points.`,
          ja: `世界の緊張度${s.tension}で平和を保ちました。独立国はすべて勝利点${peace}を獲得します。`,
        }
      : {
          en: `The game ended at world tension ${s.tension}: no peace bonus.`,
          ja: `世界の緊張度${s.tension}でゲームが終了しました。平和ボーナスはありません。`,
        },
    draws: [],
  });
}
/** The phase a game is really in at `now`, without cloning or mutating it. */
export function effectivePhase(
  state: Pick<State, "phase" | "deadline" | "round" | "totalRounds">,
  now: number,
): Phase {
  if (
    state.phase === "RUNNING" &&
    state.deadline !== null &&
    now >= state.deadline
  )
    return state.round >= state.totalRounds ? "FINISHED" : "BETWEEN_ROUNDS";
  if (
    state.phase === "BETWEEN_ROUNDS" &&
    state.deadline !== null &&
    now >= state.deadline
  )
    return "RUNNING";
  return state.phase;
}
/**
 * What a viewer may see. Teachers see everything. A team sees public
 * outcomes plus offers, declines and cancellations it is a party to.
 */
export function redactFor(
  state: State,
  viewer: string | null,
  teacher: boolean,
): State {
  if (teacher) return state;
  return {
    ...state,
    proposals: state.proposals.filter(
      (p) => p.status === "ACCEPTED" || p.from === viewer || p.to === viewer,
    ),
    events: state.events.filter(
      (e) => !e.visibleTo || (viewer !== null && e.visibleTo.includes(viewer)),
    ),
  };
}
export function reconcile(state: State, now: number): State {
  const s = upgradeState(structuredClone(state));
  if (s.phase === "RUNNING" && s.deadline !== null && now >= s.deadline)
    closeRound(s, s.deadline);
  return s;
}
/** Run only under the room lock. A late poll must not re-roll a world event. */
export function settleClock(
  state: State,
  now: number,
  dice: (sides: number) => number,
): State {
  const s = reconcile(state, now);
  if (
    !s.automatic ||
    s.phase !== "BETWEEN_ROUNDS" ||
    s.deadline === null ||
    now < s.deadline
  )
    return s;
  // If the whole room went offline, wait for the teacher instead of skipping play.
  if (now - s.deadline > CLASSROOM.recap * 1000) {
    s.deadline = null;
    s.remaining = CLASSROOM.recap;
    return s;
  }
  return execute(
    s,
    { type: "START", round: s.round },
    null,
    true,
    s.deadline,
    dice,
  );
}
function between(p: Proposal, a: Country, b: Country) {
  return (
    (p.from === a.name && p.to === b.name) ||
    (p.from === b.name && p.to === a.name)
  );
}

function treatyPairError(
  s: State,
  a: Country,
  b: Country,
  kind: Proposal["kind"],
) {
  if (kind === "TRADE") {
    if (
      s.proposals.some(
        (p) =>
          p.kind === kind &&
          p.status === "ACCEPTED" &&
          p.round === s.round &&
          between(p, a, b),
      )
    ) {
      return new RuleError("Already traded this round", "TRADE_DONE");
    }
  } else {
    const partners = allies(s, a.name);
    if (partners.includes(b.name))
      return new RuleError("Already allied", "ALREADY_ALLIED");
    if (partners.length >= 3 || allies(s, b.name).length >= 3) {
      return new RuleError("Maximum three allies", "ALLY_LIMIT");
    }
  }
}
export function treatyProposalError(
  s: State,
  from: Country,
  to: Country,
  kind: Proposal["kind"],
) {
  if (
    s.proposals.some(
      (p) => p.kind === kind && p.status === "PENDING" && between(p, from, to),
    )
  ) {
    return new RuleError("Proposal already pending", "PROPOSAL_PENDING");
  }
  if (to.used >= ORDERS_PER_ROUND)
    return new RuleError("No orders remaining", "NO_ACTIONS", {
      country: to.name,
    });
  return treatyPairError(s, from, to, kind);
}
export function treatyAcceptanceError(
  s: State,
  from: Country,
  to: Country,
  kind: Proposal["kind"],
) {
  if (s.phase !== "RUNNING")
    return new RuleError("Round is not accepting orders", "ROUND_CLOSED");
  const required =
    kind === "TRADE" ? TRADE_COST : allianceCost(from.name, to.name);
  for (const c of [from, to]) {
    const country = c.name;
    // Occupied countries may trade, but not make alliances.
    if (c.master && kind === "ALLIANCE")
      return new RuleError("Country is occupied", "COUNTRY_OCCUPIED", {
        country,
      });
    // The proposer's action is held by this offer; the one accepting needs a
    // free action of its own.
    if (c === from && c.used >= ORDERS_PER_ROUND)
      return new RuleError("No orders remaining", "NO_ACTIONS", { country });
    if (c === to) {
      const problem = noActionError(s, c, true);
      if (problem) return problem;
    }
    if (c.dip < required) {
      return new RuleError(
        "Insufficient diplomatic influence",
        "INSUFFICIENT_RESOURCE",
        {
          country,
          resource: "dip",
          required,
          current: c.dip,
        },
      );
    }
  }
  if (to.used >= ORDERS_PER_ROUND)
    return new RuleError("No orders remaining", "NO_ACTIONS", {
      country: to.name,
    });
  return treatyPairError(s, from, to, kind);
}
export function execute(
  state: State,
  cmd: Command,
  actor: string | null,
  teacher: boolean,
  now: number,
  dice: (sides: number) => number,
): State {
  const s = reconcile(state, now);
  const draws: number[] = [];
  const roll = (sides: number) => {
    const n = dice(sides);
    requireRule(
      Number.isInteger(n) && n >= 1 && n <= sides,
      "Invalid random draw",
    );
    draws.push(n);
    return n;
  };
  // Games saved before Rules v3 lack the attack count; treat it as none.
  const shape = (c: Country) =>
    JSON.stringify({ ...c, attacks: c.attacks ?? 0 });
  let tensionBefore = state.tension ?? TENSION.start;
  let previousCountries = state.countries;
  /**
   * Adds an event. `extra` narrows what it reveals: a public event can leave
   * out the command and dice, and list changes for chosen countries only.
   */
  const log = (
    en: string,
    ja: string,
    category = "ACTION",
    only?: string[],
    extra: {
      command?: false;
      draws?: false;
      worldDraw?: Event["worldDraw"];
      ongoingPenalty?: boolean;
      changesFor?: string[];
      kind?: Event["kind"];
      target?: string;
      battle?: Battle;
    } = {},
  ) =>
    s.events.push({
      sequence: s.events.length + 1,
      round: s.round,
      at: now,
      category,
      message: { en, ja },
      ...(extra.command === false ? {} : { command: cmd }),
      changes: s.countries.flatMap((c) => {
        const before = previousCountries.find((b) => b.name === c.name);
        if (extra.changesFor && !extra.changesFor.includes(c.name)) return [];
        return before && shape(before) !== shape(c)
          ? [
              {
                country: c.name,
                before: { ...before },
                after: { ...c },
                ...(actor && !teacher
                  ? {
                      estimate: [
                        projectedRoundScore(before, state),
                        projectedRoundScore(c, s),
                      ] as [number, number],
                    }
                  : {}),
              },
            ]
          : [];
      }),
      ...(extra.worldDraw ? { worldDraw: extra.worldDraw } : {}),
      ...(extra.ongoingPenalty ? { ongoingPenalty: true } : {}),
      draws: extra.draws === false ? [] : [...draws],
      ...(only ? { visibleTo: only } : {}),
      ...(extra.kind ? { kind: extra.kind } : {}),
      ...(extra.target ? { target: extra.target } : {}),
      ...(extra.battle ? { battle: extra.battle } : {}),
      // An event that hides its command also hides who gave it.
      ...(actor && !teacher && extra.command !== false ? { actor } : {}),
      ...(s.tension !== tensionBefore
        ? { tension: { before: tensionBefore, after: s.tension } }
        : {}),
    });
  // Tension moves at once, so the event that follows records it. The general
  // war announcement waits until the end of the command, after that event.
  let announceWar = false;
  const raise = (n: number) => {
    s.tension = Math.max(0, Math.min(TENSION.max, s.tension + n));
    if (!s.generalWar && s.tension >= TENSION.max) {
      s.generalWar = true;
      announceWar = true;
    }
  };
  /** Uses up a one-off effect if the country has one in force. */
  const takeEffect = (country: string, kind: EffectKind) => {
    const i = s.effects.findIndex(
      (e) =>
        e.country === country && e.kind === kind && e.untilRound >= s.round,
    );
    if (i < 0) return false;
    s.effects.splice(i, 1);
    return true;
  };
  if (cmd.type === "SYNC") return s;
  if (
    [
      "START",
      "PAUSE",
      "RESUME",
      "CLOSE",
      "LOCK",
      "ADJUST",
      "ARCHIVE",
      "HOLD_AFTER_ROUND",
      "CANCEL_HOLD",
      "FINISH",
      "OPEN_JOINING",
      "CLOSE_JOINING",
    ].includes(cmd.type)
  ) {
    requireRule(teacher, "Teacher access required / 教員権限が必要です");
    requireRule(
      cmd.round === undefined || cmd.round === s.round,
      "Stale round: refresh / ラウンドを更新してください",
      "STALE_ROUND",
    );
    requireRule(s.phase !== "ARCHIVED", "Game is archived");
    if (cmd.type === "LOCK") {
      requireRule(s.phase === "LOBBY", "Only the lobby can be locked");
      s.locked = !s.locked;
    }
    if (cmd.type === "OPEN_JOINING" || cmd.type === "CLOSE_JOINING") {
      requireRule(
        ["RUNNING", "PAUSED", "BETWEEN_ROUNDS"].includes(s.phase),
        "No active game",
      );
      s.lateJoining = cmd.type === "OPEN_JOINING";
    }
    if (cmd.type === "HOLD_AFTER_ROUND" || cmd.type === "CANCEL_HOLD") {
      requireRule(
        s.automatic &&
          s.round < s.totalRounds &&
          (s.phase === "RUNNING" || s.phase === "PAUSED"),
        "No automatic next round",
      );
      s.pauseAfterRound = cmd.type === "HOLD_AFTER_ROUND";
    }
    if (cmd.type === "FINISH") {
      requireRule(
        s.phase === "BETWEEN_ROUNDS",
        "Finish only between rounds / ラウンド間に終了してください",
      );
      finishGame(s, now);
    }
    if (cmd.type === "ARCHIVE") {
      requireRule(
        s.phase === "FINISHED" || s.phase === "LOBBY",
        "Finish the game before archiving",
      );
      s.phase = "ARCHIVED";
    }
    if (cmd.type === "CLOSE") {
      requireRule(
        s.phase === "RUNNING" || s.phase === "PAUSED",
        "No open round",
      );
      closeRound(s, now);
    }
    const recap = s.automatic && s.phase === "BETWEEN_ROUNDS";
    if (cmd.type === "PAUSE") {
      requireRule(
        s.phase === "RUNNING" || (recap && s.deadline !== null),
        "Round is not running",
      );
      s.remaining = Math.max(0, (s.deadline! - now) / 1000);
      s.deadline = null;
      if (!recap) s.phase = "PAUSED";
    }
    if (cmd.type === "RESUME") {
      requireRule(
        s.phase === "PAUSED" || (recap && s.deadline === null),
        "Round is not paused",
      );
      if (!recap) s.phase = "RUNNING";
      s.deadline = now + s.remaining * 1000;
    }
    if (cmd.type === "ADJUST") {
      requireRule(
        !["FINISHED", "ARCHIVED"].includes(s.phase),
        "Results are immutable",
      );
      const c = s.countries.find((c) => c.name === cmd.target);
      requireRule(c, "Country not found");
      requireRule(cmd.reason?.trim(), "Adjustment requires a reason");
      requireRule(
        cmd.resource && [...RESOURCES, "vp"].includes(cmd.resource),
        "Invalid resource",
      );
      requireRule(
        Number.isInteger(cmd.delta) &&
          cmd.delta !== 0 &&
          Math.abs(cmd.delta!) <= 15,
        "Adjustment must be a non-zero whole number up to 15",
      );
      if (cmd.resource === "vp") c.vp = Math.max(0, c.vp + cmd.delta!);
      else mod(c, cmd.resource as ResourceType, cmd.delta!);
    }
    if (cmd.type === "START") {
      requireRule(
        s.phase === "LOBBY" || s.phase === "BETWEEN_ROUNDS",
        "Cannot start round",
      );
      requireRule(s.countries.length >= 2, "At least two teams are required");
      s.round++;
      s.phase = "RUNNING";
      s.locked = true;
      delete s.lateJoining;
      s.remaining =
        s.automatic && s.round === 1 ? CLASSROOM.opening : s.duration;
      s.deadline = now + s.remaining * 1000;
      s.effects = s.effects.filter((e) => e.untilRound >= s.round);
      s.countries.forEach((c) => {
        c.used = 0;
        c.attacks = 0;
      });
      // Sample without replacement. Do not store a future order in the shared view.
      const used = s.usedEvents;
      if (used && used.length >= EVENT_DECK.length) used.length = 0;
      const choices = EVENT_DECK.filter((e) => !used?.includes(e.code));
      const event = choices[roll(choices.length) - 1];
      used?.push(event.code);
      const worldDraw = { code: event.code, choices: choices.length };
      s.event = event.code;
      for (const c of s.countries.filter((c) => !c.master)) {
        const ideology = INITIAL_COUNTRIES.find(
          (d) => d.name_en === c.name,
        )!.ideology;
        if (event.code === "CRASH") mod(c, "econ", -1);
        if (event.code === "TECH" && c.econ >= 4) mod(c, "econ", 1);
        if (event.code === "PANDEMIC") mod(c, "pol", -1);
        if (event.code === "PEACE") mod(c, "dip", 1);
        if (
          event.code === "WINTER" &&
          (ideology === Ideology.FASCIST || ideology === Ideology.COMMUNIST)
        )
          mod(c, "mil", -1);
        if (event.code === "STRIKES" && ideology === Ideology.LIBERAL)
          mod(c, "pol", -1);
        if (event.code === "COUP" && c.pol < 5) mod(c, "pol", -2);
        if (event.code === "SCANDAL") mod(c, "dip", -1);
        if (event.code === "ARMS" && c.mil > 5) mod(c, "mil", 1);
      }
      if (event.code === "PEACE") raise(TENSION.peaceEvent);
      const active = s.countries.filter((c) => !c.master);
      // Keep the event, recipient and standing penalty as disjoint changes.
      log(
        event.name_en + ": " + event.desc_en,
        event.name_ja + ": " + event.desc_ja,
        "EVENT",
        undefined,
        { worldDraw },
      );
      tensionBefore = s.tension;
      if (event.code === "OIL" && active.length) {
        const lucky = active[roll(active.length) - 1];
        mod(lucky, "econ", 2);
        log(
          `${OIL_FOUND}${lucky.name}`,
          `油田発見: ${lucky.name}`,
          "EVENT",
          undefined,
          {
            kind: "OIL",
            draws: false,
            target: lucky.name,
          },
        );
      }
      if (s.generalWar) {
        previousCountries = structuredClone(s.countries);
        for (const c of active) mod(c, "econ", -TENSION.generalWarEconomyLoss);
        log(
          `General war: every independent country loses ${TENSION.generalWarEconomyLoss} economy.`,
          `全面戦争：独立国はすべて経済力${TENSION.generalWarEconomyLoss}を失います。`,
          "EVENT",
          undefined,
          { ongoingPenalty: true, draws: false },
        );
      }
      previousCountries = [];
      draws.length = 0;
    }
    log(
      `Teacher: ${cmd.type}${cmd.reason ? " — " + cmd.reason : ""}`,
      `教員操作: ${cmd.type}${cmd.reason ? " — " + cmd.reason : ""}`,
      "GM",
    );
    return s;
  }
  requireRule(
    s.phase === "RUNNING",
    "Round is not accepting orders / 現在は行動できません",
    "ROUND_CLOSED",
  );
  requireRule(
    cmd.round === s.round,
    "Stale round: refresh / ラウンドを更新してください",
    "STALE_ROUND",
  );
  const c = s.countries.find((c) => c.name === actor);
  requireRule(c, "Team access required / チーム権限が必要です");
  const target = s.countries.find((c) => c.name === cmd.target);
  // Pending offers, declines and cancellations are between the two teams only.
  let privateTo: string[] | undefined;
  if (cmd.type === "PROPOSE") {
    requireRule(target && target !== c, "Select another participating country");
    requireRule(
      cmd.action === "TRADE" || cmd.action === "ALLIANCE",
      "Invalid treaty",
    );
    // Occupied countries may trade, but not make alliances.
    if (cmd.action === "ALLIANCE") {
      independent(c);
      independent(target);
    }
    // Sending holds one of the sender's actions until the offer is answered.
    const busy = noActionError(s, c);
    if (busy) throw busy;
    const problem = treatyProposalError(s, c, target, cmd.action);
    if (problem) throw problem;
    privateTo = [c.name, target.name];
    s.proposals.push({
      id: `proposal-${s.events.length + 1}-${s.round}`,
      from: c.name,
      to: target.name,
      kind: cmd.action,
      round: s.round,
      status: "PENDING",
    });
  } else if (["ACCEPT", "DECLINE", "CANCEL"].includes(cmd.type)) {
    const p = s.proposals.find((p) => p.id === cmd.proposalId);
    requireRule(p && p.status === "PENDING", "Proposal is no longer pending");
    requireRule(
      cmd.type === "CANCEL" ? p.from === c.name : p.to === c.name,
      "This proposal is not yours",
    );
    if (cmd.type === "ACCEPT") {
      const from = s.countries.find((c) => c.name === p.from)!;
      const problem = treatyAcceptanceError(s, from, c, p.kind);
      if (problem) throw problem;
      if (p.kind === "TRADE" && emptyTrade(s, from, c) && !cmd.confirmNoGain)
        throw new RuleError("Confirm trade with no gain", "NO_GAIN");
      // The proposer's held action is now spent; the one accepting spends one.
      from.used++;
      order(s, c);
      const payment =
        p.kind === "TRADE" ? TRADE_COST : allianceCost(from.name, c.name);
      cost(from, "dip", payment);
      cost(c, "dip", payment);
      if (p.kind === "TRADE") {
        mod(from, "econ", 1);
        mod(c, "econ", 1);
        if (crossBloc(from.name, c.name)) raise(TENSION.tradeAcrossGroups);
        // Turkey's Strait Control pays out on every trade while it is in force.
        for (const e of s.effects) {
          const turkey = s.countries.find((t) => t.name === e.country);
          if (
            e.kind === "STRAIT" &&
            e.untilRound >= s.round &&
            turkey &&
            !turkey.master
          )
            mod(turkey, "econ", 1);
        }
      } else {
        mod(from, "pol", 1);
        mod(c, "pol", 1);
        s.alliances.push([from.name, c.name].sort() as [string, string]);
        if (crossBloc(from.name, c.name)) raise(TENSION.allianceAcrossGroups);
      }
      p.status = "ACCEPTED";
    } else {
      p.status = cmd.type === "DECLINE" ? "DECLINED" : "CANCELLED";
      privateTo = [p.from, p.to];
    }
  } else {
    requireRule(cmd.type === "ORDER", "Unknown command");
    order(s, c);
    if (cmd.action === "SPECIAL") {
      requireRule(
        !c.master || occupiedActions(c.name).includes("SPECIAL"),
        "Occupied teams may rebuild, resist or trade / 占領中は復興・抵抗・貿易のみ可能です",
      );
      requireRule(!c.special, "Special power already used", "SPECIAL_USED");
      if (mobilizationCost(c)) cost(c, "econ", mobilizationCost(c));
      c.special = true;
      const code = INITIAL_COUNTRIES.find(
        (d) => d.name_en === c.name,
      )!.special_code;
      // Fortifications last through the end of next round.
      const fortify = (amount: number) =>
        s.effects.push({
          country: c.name,
          kind: "DEFENCE",
          amount,
          untilRound: s.round + 1,
        });
      for (const { resource, amount } of fixedGains(c, "SPECIAL") ?? [])
        mod(c, resource, amount);
      if (code === "FRA_MAGINOT") fortify(3);
      else if (code === "CZE_FORTIFY") {
        fortify(2);
      } else if (code === "CHN_GUERRILLA") {
        if (c.master) free(c);
        fortify(3);
      } else if (code === "JPN_EXPAND")
        s.effects.push({
          country: c.name,
          kind: "IGNORE_SUPPORT",
          amount: 0,
          untilRound: s.round,
        });
      else if (code === "TUR_BOSPHORUS")
        s.effects.push({
          country: c.name,
          kind: "STRAIT",
          amount: 1,
          untilRound: s.round,
        });
    } else if (c.master) {
      if (cmd.action === "REBUILD") {
        for (const { resource, amount } of fixedGains(c, "REBUILD")!)
          mod(c, resource, amount);
      } else {
        requireRule(
          cmd.action === "RESIST",
          "Occupied teams may rebuild, resist or trade / 占領中は復興・抵抗・貿易のみ可能です",
        );
        cost(c, "pol", 2);
        if (roll(10) >= RESIST_THRESHOLD) free(c);
      }
    } else if (cmd.action?.startsWith("BUILD_")) {
      const rule = development(c, cmd.action);
      requireRule(rule, "Invalid development");
      cost(c, rule.cost, rule.amount);
      mod(
        c,
        rule.gain,
        rule.high === rule.low
          ? rule.low
          : roll(10) >= rule.threshold
            ? rule.high
            : rule.low,
      );
    } else {
      requireRule(
        target && target !== c,
        "Select another participating country",
      );
      independent(target);
      if (cmd.action === "BREAK") {
        requireRule(allies(s, c.name).includes(target.name), "Not allied");
        cost(c, "pol", 2);
        s.alliances = s.alliances.filter(
          (p) => !(p.includes(c.name) && p.includes(target.name)),
        );
        raise(TENSION.allianceBroken);
      } else if (cmd.action === "SPY") {
        cost(c, "dip", 2);
        if (roll(10) >= SPY_THRESHOLD) {
          const resource = RESOURCES[roll(4) - 1],
            name = RESOURCE_NAMES[resource];
          const loss = target[resource] > 0 ? 1 : 0;
          mod(target, resource, -loss);
          // Only the spy (and the teacher) learn who did it. Everyone else, the
          // target included, sees what happened to the target and nothing more.
          log(
            `${c.name}: Sabotage → ${target.name}`,
            `${c.name}: 破壊工作 → ${target.name}`,
            "ACTION",
            [c.name],
          );
          log(
            `${target.name} suffered sabotage (${loss ? "−1" : "0"} ${name.en})`,
            `${target.name}が破壊工作を受けました（${name.ja}${loss ? "−1" : "±0"}）`,
            "ACTION",
            undefined,
            {
              command: false,
              draws: false,
              changesFor: [target.name],
              kind: "SABOTAGE",
              target: target.name,
            },
          );
        } else {
          mod(c, "pol", -1);
          raise(TENSION.spyCaught);
          log(
            `${c.name}'s agents were caught in ${target.name}`,
            `${c.name}の工作員が${target.name}で摘発されました`,
            "ACTION",
            undefined,
            { command: false, kind: "SPY_CAUGHT", target: target.name },
          );
        }
      } else {
        requireRule(cmd.action === "WAR", "Invalid action");
        requireRule(
          !allies(s, c.name).includes(target.name),
          "Break your alliance before attacking",
        );
        requireRule(
          (c.attacks ?? 0) < ATTACKS_PER_ROUND,
          "Each country can attack only once per round / 各国は1ラウンドに1回しか攻撃できません",
          "ALREADY_ATTACKED",
        );
        cost(c, "mil", WAR_COST.mil);
        cost(c, "pol", WAR_COST.pol);
        c.attacks = (c.attacks ?? 0) + 1;
        const ignoreSupport = takeEffect(c.name, "IGNORE_SUPPORT");
        // The attacker rolls first; `warOdds` in rules.ts mirrors these sums.
        const attack =
            battleStrength(c.mil, allies(s, c.name).length) + roll(6),
          defense =
            battleStrength(
              target.mil,
              ignoreSupport ? 0 : allies(s, target.name).length,
            ) +
            defenceBonus(s, target.name) +
            roll(6);
        const battle: Battle = {
          attacker: c.name,
          defender: target.name,
          attack,
          defense,
          won: attack > defense,
          occupied: false,
          endedAlliances: [],
        };
        if (attack > defense) {
          const loot = Math.min(WAR_RESULT.loot, target.econ);
          mod(target, "econ", -WAR_RESULT.damage.econ);
          mod(target, "mil", -WAR_RESULT.damage.mil);
          mod(c, "econ", loot);
          c.vp += WAR_RESULT.victoryPoints;
          raise(TENSION.warWon);
          if (!target.econ || !target.mil) {
            target.master = c.name;
            battle.occupied = true;
            battle.endedAlliances = cancelTreaties(s, target.name);
            raise(TENSION.conquest);
            for (const puppet of s.countries.filter(
              (p) => p.master === target.name,
            )) {
              free(puppet);
              c.vp += WAR_RESULT.liberationPoints;
              log(
                `${LIBERATED}${puppet.name}`,
                `解放: ${puppet.name}`,
                "WAR",
                undefined,
                { kind: "LIBERATION", target: puppet.name },
              );
            }
          }
        } else {
          mod(c, "mil", -WAR_RESULT.defeatMilitaryLoss);
          target.vp += WAR_RESULT.defenderPoints;
          raise(TENSION.warLost);
        }
        const winner = battle.won ? c.name : target.name;
        log(
          `Battle: ${c.name} ${attack} vs ${target.name} ${defense} — ${winner} wins`,
          `戦闘: ${c.name} ${attack} 対 ${target.name} ${defense} — ${winner}の勝利`,
          "WAR",
          undefined,
          { battle },
        );
      }
    }
  }
  // execute works on a clone. Reject after affordability/eligibility checks
  // without committing any resource, action or power when confirmation is missing.
  if (
    cmd.type === "ORDER" &&
    cmd.action &&
    !cmd.confirmNoGain &&
    noBenefit(
      state.countries.find((d) => d.name === c.name)!,
      cmd.action,
    )
  )
    throw new RuleError("Confirm action with no gain", "NO_GAIN");
  const label = ORDERS.find((a) => a[0] === cmd.action);
  if (cmd.action !== "WAR" && cmd.action !== "SPY")
    log(
      `${c.name}: ${label?.[1] ?? cmd.type}${target ? " → " + target.name : ""}`,
      `${c.name}: ${label?.[2] ?? cmd.type}${target ? " → " + target.name : ""}`,
      ["PROPOSE", "ACCEPT", "DECLINE", "CANCEL"].includes(cmd.type)
        ? "TREATY"
        : "ACTION",
      privateTo,
    );
  if (announceWar)
    log(
      "General war breaks out! Every independent country will lose economy each round and no peace bonus can be earned.",
      "全面戦争が勃発しました。独立国は毎ラウンド経済力を失い、平和ボーナスは得られません。",
      "EVENT",
      undefined,
      { command: false, draws: false, changesFor: [], kind: "GENERAL_WAR" },
    );
  return s;
}

export const PHASE_NAMES: Record<string, Localized> = {
  LOBBY: { en: "Lobby", ja: "参加受付" },
  RUNNING: { en: "Round in progress", ja: "ラウンド進行中" },
  PAUSED: { en: "Paused", ja: "一時停止" },
  BETWEEN_ROUNDS: { en: "Round recap", ja: "振り返り" },
  FINISHED: { en: "Finished", ja: "終了" },
  ARCHIVED: { en: "Archived", ja: "アーカイブ" },
};
