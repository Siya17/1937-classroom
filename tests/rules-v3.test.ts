import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  execute,
  reconcile,
  redactFor,
  defenceBonus,
  type State,
  type Command,
} from "../src/lib/classroom";
import { EVENT_DECK } from "../src/lib/gameEngine";
import { RuleError, TENSION, peaceBonus, warOdds } from "../src/lib/rules";
import { getNotices } from "../src/lib/notifications";

const now = 100000;
/** A running first round with only the named countries in play. */
function world(...names: string[]) {
  const s = initialState(3);
  s.countries = s.countries.filter((c) => names.includes(c.name));
  s.phase = "RUNNING";
  s.round = 1;
  s.deadline = now + 10000;
  return s;
}
const get = (s: State, name: string) =>
  s.countries.find((c) => c.name === name)!;
/** Dice that return the given values in order, and fail if asked for more. */
const queue = (...values: number[]) => {
  const rest = [...values];
  return (sides: number) => {
    const v = rest.shift();
    assert.ok(v !== undefined && v <= sides, "unexpected dice request");
    return v;
  };
};
function act(
  s: State,
  cmd: Command,
  actor: string,
  dice: (sides: number) => number = (n) => n,
) {
  return execute(s, { ...cmd, round: s.round }, actor, false, now, dice);
}
function teacher(s: State, cmd: Command, dice = (n: number) => n) {
  return execute(s, { ...cmd, round: s.round }, null, true, now, dice);
}
const attack = (s: State, from: string, to: string, a = 6, d = 1) =>
  act(s, { type: "ORDER", action: "WAR", target: to }, from, queue(a, d));
function rejection(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    assert.ok(e instanceof RuleError);
    return e;
  }
  assert.fail("expected the command to be rejected");
}
const special = (s: State, who: string) =>
  act(s, { type: "ORDER", action: "SPECIAL" }, who);

// --- saved games ------------------------------------------------------------

test("a game saved under Rules v2 loads with the new fields and no phantom changes", () => {
  const s = world("Germany", "UK");
  const old = JSON.parse(JSON.stringify(s));
  old.rulesVersion = "classroom-v2";
  delete old.tension;
  delete old.generalWar;
  delete old.effects;
  for (const c of old.countries) delete c.attacks;
  const loaded = reconcile(old, now);
  assert.equal(loaded.rulesVersion, "classroom-v4");
  assert.equal(loaded.tension, TENSION.start);
  assert.equal(loaded.generalWar, false);
  assert.deepEqual(loaded.effects, []);
  // The first command after the upgrade records only what it really changed.
  const next = act(old, { type: "ORDER", action: "BUILD_ECON" }, "Germany");
  const event = next.events.at(-1)!;
  assert.deepEqual(
    event.changes!.map((c) => c.country),
    ["Germany"],
  );
  assert.equal(event.tension, undefined);
});

// --- curbing war ------------------------------------------------------------

test("a country can attack once a round, and again after the next round starts", () => {
  let s = world("Germany", "Austria");
  s = attack(s, "Germany", "Austria");
  const again = rejection(() => attack(s, "Germany", "Austria"));
  assert.equal(again.code, "ALREADY_ATTACKED");
  // The rejected command left no trace.
  assert.equal(get(s, "Germany").used, 1);
  s = teacher(s, { type: "CLOSE" });
  s = teacher(
    s,
    { type: "START" },
    () => EVENT_DECK.findIndex((e) => e.code === "PEACE") + 1,
  );
  assert.equal(get(s, "Germany").attacks, 0);
  assert.doesNotThrow(() => attack(s, "Germany", "Austria"));
});

test("a victory costs the target 2 economy and 2 military, and loot is at most 2", () => {
  let s = world("Germany", "Austria");
  const before = get(s, "Austria"); // economy 4, military 3
  s = attack(s, "Germany", "Austria");
  const austria = get(s, "Austria");
  assert.equal(austria.econ, before.econ - 2);
  assert.equal(austria.mil, before.mil - 2);
  assert.equal(austria.master, null, "a small country survives a first defeat");
  assert.equal(get(s, "Germany").vp, 3);
  assert.equal(get(s, "Germany").econ, 6 + 2);
  // Loot cannot exceed what the target had.
  const poor = world("Germany", "Austria");
  get(poor, "Austria").econ = 1;
  get(poor, "Austria").mil = 9;
  assert.equal(
    get(attack(poor, "Germany", "Austria", 6, 1), "Germany").econ,
    6 + 1,
  );
});

test("a second defeat can occupy a country that survived the first", () => {
  let s = world("Germany", "Austria");
  s = attack(s, "Germany", "Austria");
  s = teacher(s, { type: "CLOSE" });
  s = teacher(
    s,
    { type: "START" },
    () => EVENT_DECK.findIndex((e) => e.code === "PEACE") + 1,
  );
  s = attack(s, "Germany", "Austria");
  assert.equal(get(s, "Austria").master, "Germany");
});

// --- world tension ----------------------------------------------------------

test("war moves tension: +2 for a victory, +1 for a defeat, +1 more for a conquest", () => {
  const won = attack(world("Germany", "UK"), "Germany", "UK");
  assert.equal(won.tension, 3 + TENSION.warWon);
  const lost = attack(world("Germany", "UK"), "Germany", "UK", 1, 6);
  assert.equal(lost.tension, 3 + TENSION.warLost);
  assert.equal(get(lost, "UK").vp, 2);
  const weak = world("Germany", "Austria");
  get(weak, "Austria").econ = 2;
  get(weak, "Austria").mil = 2;
  const conquered = attack(weak, "Germany", "Austria");
  assert.equal(get(conquered, "Austria").master, "Germany");
  assert.equal(conquered.tension, 3 + TENSION.warWon + TENSION.conquest);
  // The event says how far tension moved.
  assert.deepEqual(conquered.events.at(-1)!.tension, {
    before: 3,
    after: conquered.tension,
  });
});

test("breaking an alliance raises tension; a caught spy raises it, a successful one does not", () => {
  const allied = world("Germany", "Japan");
  allied.alliances = [["Germany", "Japan"]];
  const broken = act(
    allied,
    { type: "ORDER", action: "BREAK", target: "Japan" },
    "Germany",
  );
  assert.equal(broken.tension, 3 + TENSION.allianceBroken);
  const spy = (rolls: number[]) =>
    act(
      world("Germany", "UK"),
      { type: "ORDER", action: "SPY", target: "UK" },
      "Germany",
      queue(...rolls),
    );
  assert.equal(spy([1]).tension, 3 + TENSION.spyCaught);
  assert.equal(spy([9, 1]).tension, 3);
});

test("deals between different groups lower tension; deals inside a group do not", () => {
  const deal = (a: string, b: string, kind: "TRADE" | "ALLIANCE") => {
    let s = world(a, b);
    s = act(s, { type: "PROPOSE", action: kind, target: b }, a);
    const id = s.proposals[0].id;
    return act(s, { type: "ACCEPT", proposalId: id }, b);
  };
  assert.equal(
    deal("Germany", "UK", "TRADE").tension,
    3 + TENSION.tradeAcrossGroups,
  );
  assert.equal(deal("Germany", "Japan", "TRADE").tension, 3);
  assert.equal(
    deal("UK", "USSR", "ALLIANCE").tension,
    3 + TENSION.allianceAcrossGroups,
  );
  assert.equal(deal("UK", "France", "ALLIANCE").tension, 3);
});

test("the peace event lowers tension once, and tension stays between 0 and 10", () => {
  const peace = EVENT_DECK.findIndex((e) => e.code === "PEACE") + 1;
  let s = world("Germany", "UK");
  s.phase = "BETWEEN_ROUNDS";
  s = teacher(s, { type: "START" }, () => peace);
  assert.equal(s.tension, 3 + TENSION.peaceEvent);
  // A trade between groups at tension 0 cannot go below it.
  const calm = world("Germany", "UK");
  calm.tension = 0;
  let c = act(
    calm,
    { type: "PROPOSE", action: "TRADE", target: "UK" },
    "Germany",
  );
  c = act(c, { type: "ACCEPT", proposalId: c.proposals[0].id }, "UK");
  assert.equal(c.tension, 0);
});

test("general war is announced once, then costs every independent country economy each round", () => {
  let s = world("Germany", "Japan", "UK", "Austria");
  s.tension = 9;
  s = attack(s, "Germany", "UK");
  assert.equal(s.tension, TENSION.max);
  assert.equal(s.generalWar, true);
  s = attack(s, "Japan", "Austria");
  assert.equal(
    s.events.filter((e) => e.kind === "GENERAL_WAR").length,
    1,
    "announced once",
  );
  // The announcement follows the battle that caused it.
  const kinds = s.events.map((e) => e.kind ?? e.category);
  assert.ok(kinds.indexOf("GENERAL_WAR") > kinds.indexOf("WAR"));
  const before = s.countries.map((c) => ({
    name: c.name,
    econ: c.econ,
    master: c.master,
  }));
  s = teacher(s, { type: "CLOSE" });
  const closed = s.countries.map((c) => c.econ);
  s = teacher(
    s,
    { type: "START" },
    () => EVENT_DECK.findIndex((e) => e.code === "PEACE") + 1,
  );
  s.countries.forEach((c, i) => {
    const expected = before[i].master
      ? closed[i]
      : closed[i] - TENSION.generalWarEconomyLoss;
    assert.equal(c.econ, Math.max(0, expected), c.name);
  });
  // Peace after general war does not undo it.
  assert.equal(s.generalWar, true);
});

test("peace bonus: 3 victory points at tension 4 or less, 1 at 5 to 7, none at 8 or more", () => {
  assert.deepEqual(
    [0, 4, 5, 7, 8, 10].map((t) => peaceBonus(t, false)),
    [3, 3, 1, 1, 0, 0],
  );
  assert.equal(peaceBonus(2, true), 0, "general war cancels the bonus");
  const closeAt = (tension: number, generalWar = false, rounds = 1) => {
    const s = world("Germany", "UK", "Austria");
    s.totalRounds = rounds;
    s.tension = tension;
    s.generalWar = generalWar;
    get(s, "Austria").master = "Germany";
    return teacher(s, { type: "CLOSE" });
  };
  const base = closeAt(9, true); // no bonus
  for (const [tension, bonus] of [
    [4, 3],
    [6, 1],
    [8, 0],
  ] as const) {
    const s = closeAt(tension);
    assert.equal(s.phase, "FINISHED");
    for (const name of ["Germany", "UK"])
      assert.equal(
        s.summaries[0].scores[name] - base.summaries[0].scores[name],
        bonus,
        `${name} at ${tension}`,
      );
    assert.equal(
      s.summaries[0].scores.Austria,
      base.summaries[0].scores.Austria,
      "an occupied country earns no peace bonus",
    );
  }
  // The bonus is for the end of the game only.
  const mid = closeAt(2, false, 3);
  assert.equal(
    mid.summaries[0].scores.UK,
    closeAt(9, true, 3).summaries[0].scores.UK,
  );
  assert.equal(mid.summaries[0].tension, 2);
});

// --- national advantages ----------------------------------------------------

test("France and Czechoslovakia fortify until the end of next round", () => {
  let s = world("France", "Czech", "Germany");
  const czMil = get(s, "Czech").mil;
  s = special(s, "France");
  assert.equal(defenceBonus(s, "France"), 3);
  const cz = act(s, { type: "ORDER", action: "SPECIAL" }, "Czech");
  assert.equal(get(cz, "Czech").mil, czMil + 2);
  assert.equal(defenceBonus(cz, "Czech"), 2);
  // Still in force in round 2, gone by round 3.
  let next = teacher(cz, { type: "CLOSE" });
  const peace = () => EVENT_DECK.findIndex((e) => e.code === "PEACE") + 1;
  next = teacher(next, { type: "START" }, peace);
  assert.equal(defenceBonus(next, "France"), 3);
  next = teacher(teacher(next, { type: "CLOSE" }), { type: "START" }, peace);
  assert.equal(defenceBonus(next, "France"), 0);
  assert.deepEqual(next.effects, []);
});

test("Poland, Spain and Italy gain what their cards promise", () => {
  const poland = special(world("Poland", "UK"), "Poland");
  const before = get(world("Poland"), "Poland");
  assert.equal(get(poland, "Poland").mil, before.mil + 3);
  assert.equal(get(poland, "Poland").econ, before.econ - 1);

  const s = world("Spain", "UK");
  Object.assign(get(s, "Spain"), { econ: 1, mil: 5, pol: 2, dip: 0 });
  const spain = get(special(s, "Spain"), "Spain");
  assert.deepEqual([spain.econ, spain.mil, spain.pol, spain.dip], [3, 5, 3, 3]);

  const italy = special(world("Italy", "UK"), "Italy");
  assert.equal(get(italy, "Italy").pol, get(world("Italy"), "Italy").pol + 3);
});

test("China's advantage works under occupation; no other country's does", () => {
  const s = world("China", "Japan");
  get(s, "China").master = "Japan";
  get(s, "China").econ = 0;
  get(s, "China").mil = 1;
  const freed = special(s, "China");
  assert.equal(get(freed, "China").master, null);
  assert.ok(get(freed, "China").econ >= 3 && get(freed, "China").mil >= 3);
  assert.equal(defenceBonus(freed, "China"), 3);
  assert.equal(get(freed, "China").used, 1);

  const poland = world("Poland", "Germany");
  get(poland, "Poland").master = "Germany";
  assert.throws(() => special(poland, "Poland"), /rebuild, resist or trade/);
});

test("Turkey's Strait Control pays on every trade this round and then lapses", () => {
  let s = world("Turkey", "UK", "France");
  const base = get(s, "Turkey").econ;
  s = special(s, "Turkey");
  s = act(s, { type: "PROPOSE", action: "TRADE", target: "France" }, "UK");
  s = act(s, { type: "ACCEPT", proposalId: s.proposals[0].id }, "France");
  assert.equal(get(s, "Turkey").econ, base + 1);
  // It lapses when the next round starts.
  s = teacher(
    teacher(s, { type: "CLOSE" }),
    { type: "START" },
    () => EVENT_DECK.findIndex((e) => e.code === "PEACE") + 1,
  );
  assert.deepEqual(s.effects, []);
  // An occupied Turkey gets nothing.
  let t = world("Turkey", "UK", "France", "Germany");
  t = special(t, "Turkey");
  get(t, "Turkey").master = "Germany";
  const held = get(t, "Turkey").econ;
  t = act(t, { type: "PROPOSE", action: "TRADE", target: "France" }, "UK");
  t = act(t, { type: "ACCEPT", proposalId: t.proposals[0].id }, "France");
  assert.equal(get(t, "Turkey").econ, held);
});

test("the attack preview matches the engine with fortifications and Imperial Sphere", () => {
  // Maginot France defends against Germany; Germany has an ally to bring.
  for (const sphere of [false, true])
    for (const defenderAllies of [0, 1])
      for (let a = 1; a <= 6; a++)
        for (let d = 1; d <= 6; d++) {
          const s = world("Japan", "Germany", "France", "UK");
          s.effects.push({
            country: "France",
            kind: "DEFENCE",
            amount: 3,
            untilRound: 2,
          });
          if (sphere)
            s.effects.push({
              country: "Japan",
              kind: "IGNORE_SUPPORT",
              amount: 0,
              untilRound: 1,
            });
          if (defenderAllies) s.alliances.push(["France", "UK"]);
          get(s, "Japan").mil = 7;
          get(s, "Japan").pol = 5;
          const odds = warOdds(
            { mil: 7, allies: 0, ignoreSupport: sphere },
            { mil: get(s, "France").mil, allies: defenderAllies, bonus: 3 },
          );
          const after = attack(s, "Japan", "France", a, d);
          const won = get(after, "Japan").vp === 3;
          assert.equal(
            won,
            odds.attack + a > odds.defense + d,
            `${sphere} ${defenderAllies} ${a},${d}`,
          );
          // Imperial Sphere is used up by the attack.
          assert.equal(
            after.effects.some((e) => e.kind === "IGNORE_SUPPORT"),
            false,
          );
        }
  const odds = warOdds({ mil: 7, allies: 0 }, { mil: 5, allies: 1, bonus: 3 });
  assert.equal(odds.defense, 5 + 2 + 3);
});

// --- espionage --------------------------------------------------------------

test("a successful sabotage shows the class what happened but not who did it", () => {
  const s = act(
    world("Germany", "UK", "USA"),
    { type: "ORDER", action: "SPY", target: "UK" },
    "Germany",
    queue(9, 1),
  );
  assert.equal(get(s, "UK").econ, get(world("UK"), "UK").econ - 1);
  const seenBy = (viewer: string | null, isTeacher = false) =>
    redactFor(s, viewer, isTeacher).events.filter((e) => e.sequence > 0);
  const publicEvent = s.events.find((e) => e.kind === "SABOTAGE")!;
  assert.equal(publicEvent.message.en, "UK suffered sabotage (−1 Economy)");
  assert.equal(publicEvent.command, undefined);
  assert.deepEqual(publicEvent.draws, []);
  assert.deepEqual(
    publicEvent.changes!.map((c) => c.country),
    ["UK"],
  );
  for (const bystander of ["USA", "UK"])
    assert.ok(
      !JSON.stringify(seenBy(bystander)).includes("Germany"),
      `${bystander} must not see the spy`,
    );
  assert.ok(seenBy("USA").some((e) => e.kind === "SABOTAGE"));
  // The spy and the teacher still get the full record.
  assert.ok(JSON.stringify(seenBy("Germany")).includes("Sabotage → UK"));
  assert.ok(JSON.stringify(seenBy(null, true)).includes("Sabotage → UK"));
});

test("a caught spy is named in public and raises tension", () => {
  const s = act(
    world("Germany", "UK", "USA"),
    { type: "ORDER", action: "SPY", target: "UK" },
    "Germany",
    queue(1),
  );
  const event = redactFor(s, "USA", false).events.at(-1)!;
  assert.equal(event.message.en, "Germany's agents were caught in UK");
  assert.deepEqual(event.tension, { before: 3, after: 3 + TENSION.spyCaught });
  assert.equal(get(s, "Germany").pol, get(world("Germany"), "Germany").pol - 1);
});

// --- notices ----------------------------------------------------------------

test("only the sabotaged country is told, and everyone is told about a general war", () => {
  const spied = act(
    world("Germany", "UK", "USA"),
    { type: "ORDER", action: "SPY", target: "UK" },
    "Germany",
    queue(9, 1),
  );
  const messages = (s: State, who: string) =>
    getNotices(redactFor(s, who, false), who, "en").map((n) =>
      [n.headline, n.message].filter(Boolean).join(" — "),
    );
  assert.ok(messages(spied, "UK").some((m) => /was sabotaged/.test(m)));
  for (const other of ["Germany", "USA"])
    assert.ok(!messages(spied, other).some((m) => /sabotaged/.test(m)));
  // Nobody is told who did it.
  assert.ok(!messages(spied, "UK").some((m) => m.includes("Germany")));

  const s = world("Germany", "UK", "USA");
  s.tension = 9;
  const war = attack(s, "Germany", "UK");
  assert.equal(war.generalWar, true);
  for (const who of ["Germany", "UK", "USA"])
    assert.ok(
      messages(war, who).some((m) => /General war has broken out/.test(m)),
      who + " is told",
    );
});
