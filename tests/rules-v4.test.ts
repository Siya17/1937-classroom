import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  execute,
  reconcile,
  redactFor,
  actionsLeft,
  heldActions,
  type State,
  type Command,
} from "../src/lib/classroom";
import { RuleError } from "../src/lib/rules";
import { roundProgress } from "../src/lib/progress";
import { eventTitle, unavailable } from "../src/lib/presentation";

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
const teacher = (s: State, cmd: Command) =>
  execute(s, { ...cmd, round: s.round }, null, true, now, (n) => n);
function rejection(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    assert.ok(e instanceof RuleError);
    return e;
  }
  assert.fail("expected the command to be rejected");
}
const propose = (s: State, from: string, to: string, kind = "TRADE") =>
  act(s, { type: "PROPOSE", action: kind, target: to }, from);
const reply = (s: State, type: string, who: string, index = -1) =>
  act(s, { type, proposalId: s.proposals.at(index)!.id }, who);
const build = (s: State, who: string) =>
  act(s, { type: "ORDER", action: "BUILD_ECON" }, who);

// --- offers hold an action --------------------------------------------------

test("sending an offer holds one of the sender's actions", () => {
  const s = propose(world("Germany", "UK"), "Germany", "UK");
  const germany = get(s, "Germany");
  assert.equal(germany.used, 0, "nothing is spent yet");
  assert.equal(heldActions(s, "Germany"), 1);
  assert.equal(actionsLeft(s, germany), 1);
  const one = build(s, "Germany");
  const held = rejection(() => build(one, "Germany"));
  assert.equal(held.code, "ACTIONS_HELD");
  assert.equal(
    rejection(() => propose(one, "Germany", "UK", "ALLIANCE")).code,
    "ACTIONS_HELD",
  );
  assert.match(
    unavailable(one, get(one, "Germany"), "BUILD_MIL", "en"),
    /held by your offer to United Kingdom/,
  );
});

test("declining, cancelling and the round ending give the held action back", () => {
  const sent = propose(world("Germany", "UK"), "Germany", "UK");
  for (const freed of [
    reply(sent, "DECLINE", "UK"),
    reply(sent, "CANCEL", "Germany"),
    teacher(sent, { type: "CLOSE" }),
  ]) {
    assert.equal(heldActions(freed, "Germany"), 0);
    assert.equal(get(freed, "Germany").used, 0);
  }
  assert.equal(
    actionsLeft(reply(sent, "DECLINE", "UK"), get(sent, "Germany")),
    2,
  );
});

test("accepting spends the held action and one of the other team's", () => {
  const sent = propose(world("Germany", "UK"), "Germany", "UK");
  const done = reply(sent, "ACCEPT", "UK");
  assert.equal(get(done, "Germany").used, 1);
  assert.equal(heldActions(done, "Germany"), 0);
  assert.equal(actionsLeft(done, get(done, "Germany")), 1);
  assert.equal(get(done, "UK").used, 1);
});

test("a team whose actions are all held cannot accept, and is told why", () => {
  let s = world("Germany", "UK", "France", "Japan");
  s = propose(s, "UK", "France");
  s = propose(s, "UK", "Japan");
  s = propose(s, "Germany", "UK");
  const e = rejection(() => reply(s, "ACCEPT", "UK"));
  assert.equal(e.code, "ACTIONS_HELD");
  assert.equal(e.params.country, "UK");
  // Cancelling one offer frees the action.
  const freed = act(s, { type: "CANCEL", proposalId: s.proposals[0].id }, "UK");
  assert.doesNotThrow(() => reply(freed, "ACCEPT", "UK"));
});

test("round progress keeps outstanding offers separate from finished teams", () => {
  let s = world("Germany", "UK", "France");
  s = propose(s, "Germany", "UK");
  let p = roundProgress(s);
  assert.deepEqual(p.idle, ["UK", "France"], "holding an action is not idle");
  assert.equal(p.held("Germany"), 1);
  s = build(s, "Germany");
  p = roundProgress(s);
  assert.equal(p.done, 0);
  assert.ok(p.waiting.includes("Germany"));
  assert.equal(p.allDone, false);
});

// --- occupied countries may trade -------------------------------------------

test("occupied countries can propose and accept trade, but not alliances", () => {
  let s = world("Germany", "Austria", "UK");
  get(s, "Austria").master = "Germany";
  s = propose(s, "Austria", "UK");
  const econ = get(s, "Austria").econ;
  s = reply(s, "ACCEPT", "UK");
  assert.equal(get(s, "Austria").econ, econ + 1);
  assert.equal(get(s, "Austria").used, 1);
  // And the other way round, with its occupier.
  let t = world("Germany", "Austria");
  get(t, "Austria").master = "Germany";
  t = propose(t, "Germany", "Austria");
  assert.doesNotThrow(() => reply(t, "ACCEPT", "Austria"));
  const occupied = world("Germany", "Austria", "UK");
  get(occupied, "Austria").master = "Germany";
  assert.throws(() => propose(occupied, "Austria", "UK", "ALLIANCE"));
  assert.throws(() => propose(occupied, "UK", "Austria", "ALLIANCE"));
  assert.equal(
    unavailable(occupied, get(occupied, "Austria"), "TRADE", "en"),
    "",
  );
  assert.match(
    unavailable(occupied, get(occupied, "Austria"), "BUILD_ECON", "en"),
    /occupied/,
  );
});

test("an occupation ends alliances and alliance offers, but trade offers stay open", () => {
  let s = world("Germany", "Austria", "Italy", "UK", "Turkey");
  s.alliances = [["Austria", "Italy"]];
  get(s, "Austria").econ = 2;
  get(s, "Austria").mil = 2;
  s = propose(s, "UK", "Austria");
  s = propose(s, "Turkey", "Austria", "ALLIANCE");
  s = act(
    s,
    { type: "ORDER", action: "WAR", target: "Austria" },
    "Germany",
    queue(6, 1),
  );
  assert.equal(get(s, "Austria").master, "Germany");
  assert.deepEqual(s.alliances, []);
  assert.equal(s.proposals[0].status, "PENDING", "trade offer survives");
  assert.equal(s.proposals[1].status, "CANCELLED", "alliance offer ends");
  const battle = s.events.at(-1)!.battle!;
  assert.deepEqual(battle, {
    attacker: "Germany",
    defender: "Austria",
    attack: 8 - 2 + 6,
    defense: 2 + 2 * 1 + 1, // military, one ally, the die
    won: true,
    occupied: true,
    endedAlliances: ["Italy"],
  });
  assert.doesNotThrow(() => reply(s, "ACCEPT", "Austria", 0));
});

// --- clearer events ---------------------------------------------------------

test("a battle names its winner, in the data and in the history title", () => {
  const won = act(
    world("Germany", "UK"),
    { type: "ORDER", action: "WAR", target: "UK" },
    "Germany",
    queue(6, 1),
  );
  const event = won.events.at(-1)!;
  assert.match(event.message.en, /— Germany wins$/);
  assert.equal(event.battle!.won, true);
  assert.equal(
    eventTitle(event, "en"),
    "Germany defeated United Kingdom (12 to 7)",
  );
  const lost = act(
    world("Germany", "UK"),
    { type: "ORDER", action: "WAR", target: "UK" },
    "Germany",
    queue(1, 6),
  );
  assert.equal(
    eventTitle(lost.events.at(-1)!, "en"),
    "United Kingdom held off Germany's attack (12 to 7)",
  );
});

test("tribute at round close is announced with what it changed", () => {
  let s = world("Germany", "Austria", "UK");
  get(s, "Austria").master = "Germany";
  s = teacher(s, { type: "CLOSE" });
  const i = s.events.findIndex((e) => e.kind === "TRIBUTE");
  assert.ok(i >= 0);
  const tribute = s.events[i];
  assert.deepEqual(tribute.tribute, [{ from: "Austria", to: "Germany" }]);
  assert.deepEqual(
    tribute.changes!.map((c) => [c.country, c.before.econ, c.after.econ]),
    [
      ["Germany", 6, 7],
      ["Austria", 4, 3],
    ],
  );
  assert.ok(
    i < s.events.findIndex((e) => e.category === "ROUND"),
    "tribute comes before the round summary",
  );
  assert.equal(
    eventTitle(tribute, "en"),
    "Tribute: Austria paid 1 economy to Germany",
  );
  // No occupied countries, no tribute event.
  const calm = teacher(world("Germany", "UK"), { type: "CLOSE" });
  assert.ok(!calm.events.some((e) => e.kind === "TRIBUTE"));
});

test("events name the acting team, except where that would expose a spy", () => {
  const built = build(world("Germany", "UK"), "Germany");
  assert.equal(built.events.at(-1)!.actor, "Germany");
  const spied = act(
    world("Germany", "UK"),
    { type: "ORDER", action: "SPY", target: "UK" },
    "Germany",
    queue(10, 1),
  );
  const seenByUK = redactFor(spied, "UK", false).events;
  assert.ok(seenByUK.every((e) => e.actor !== "Germany"));
  const started = teacher(initialState(), { type: "START" });
  assert.ok(started.events.every((e) => e.actor === undefined));
});

test("a game saved under Rules v3 continues under v4", () => {
  const old = JSON.parse(JSON.stringify(world("Germany", "UK")));
  old.rulesVersion = "classroom-v3";
  const loaded = reconcile(old, now);
  assert.equal(loaded.rulesVersion, "classroom-v4");
  assert.deepEqual(loaded.countries, world("Germany", "UK").countries);
});
