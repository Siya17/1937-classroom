import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  reconcile,
  redactFor,
  type State,
} from "../src/lib/classroom";
import { EVENT_DECK } from "../src/lib/gameEngine";
import { getNotices, projectorNotices } from "../src/lib/notifications";
import { describeOutcome } from "../src/lib/outcome";
import { eventTitle } from "../src/lib/presentation";
import { world, get, act, run, teacher, queue, now } from "./helpers-v4";

// --- why an offer ended -----------------------------------------------------

/** The treaty-reply messages a team sees. */
const replies = (s: State, who: string) =>
  getNotices(redactFor(s, who, false), who, "en")
    .filter((n) => n.kind === "reply")
    .map((n) => n.message);
const propose = (s: State, from: string, to: string, kind = "TRADE") =>
  act(s, { type: "PROPOSE", action: kind, target: to }, from);
const cancel = (s: State, who: string) =>
  act(s, { type: "CANCEL", proposalId: s.proposals.at(-1)!.id }, who);
/** Germany defeats and occupies Austria. */
const occupyAustria = (s: State) => {
  get(s, "Austria").econ = 2;
  get(s, "Austria").mil = 2;
  return act(
    s,
    { type: "ORDER", action: "WAR", target: "Austria" },
    "Germany",
    queue(6, 1),
  );
};

test("cancelling your own trade offer to an occupied country is a plain withdrawal", () => {
  let s = world("Germany", "Austria", "UK");
  get(s, "Austria").master = "Germany";
  s = cancel(propose(s, "UK", "Austria"), "UK");
  assert.deepEqual(replies(s, "UK"), [], "the sender already knows");
  assert.deepEqual(replies(s, "Austria"), [
    "United Kingdom withdrew the proposal.",
  ]);
});

test("an occupied country withdrawing its trade offer is a plain withdrawal", () => {
  let s = world("Germany", "Austria", "UK");
  get(s, "Austria").master = "Germany";
  s = cancel(propose(s, "Austria", "UK"), "Austria");
  assert.equal(s.proposals[0].endedByOccupation, undefined);
  assert.deepEqual(replies(s, "UK"), ["Austria withdrew the proposal."]);
});

test("an occupation ending an alliance offer to the occupied country tells both sides why", () => {
  let s = propose(
    world("Germany", "Austria", "UK"),
    "UK",
    "Austria",
    "ALLIANCE",
  );
  s = occupyAustria(s);
  assert.equal(s.proposals[0].status, "CANCELLED");
  assert.equal(s.proposals[0].endedByOccupation, "Austria");
  assert.deepEqual(replies(s, "UK"), [
    "Your alliance offer to Austria ended because it was occupied. The action it held is free again.",
  ]);
  assert.deepEqual(replies(s, "Austria"), [
    "United Kingdom's alliance offer ended because your country was occupied.",
  ]);
});

test("an occupation ending the occupied country's own alliance offer tells both sides why", () => {
  let s = propose(
    world("Germany", "Austria", "UK"),
    "Austria",
    "UK",
    "ALLIANCE",
  );
  s = occupyAustria(s);
  assert.equal(s.proposals[0].endedByOccupation, "Austria");
  assert.deepEqual(replies(s, "UK"), [
    "Austria's alliance offer ended because it was occupied.",
  ]);
  assert.deepEqual(replies(s, "Austria"), [
    "Your alliance offer to United Kingdom ended because your country was occupied. The action it held is free again.",
  ]);
});

test("the reason holds even after the occupied country is free again", () => {
  let s = propose(
    world("Germany", "Austria", "UK"),
    "UK",
    "Austria",
    "ALLIANCE",
  );
  s = occupyAustria(s);
  get(s, "Austria").master = null;
  assert.deepEqual(replies(s, "UK"), [
    "Your alliance offer to Austria ended because it was occupied. The action it held is free again.",
  ]);
});

// --- liberation and oil have their own kind ---------------------------------

/** France occupies Germany, which holds Austria: Austria is liberated. */
function liberation() {
  const s = world("France", "Germany", "Austria");
  get(s, "Austria").master = "Germany";
  get(s, "Germany").econ = 2;
  get(s, "Germany").mil = 2;
  return run(
    s,
    { type: "ORDER", action: "WAR", target: "Germany" },
    "France",
    queue(6, 1),
  );
}

test("a liberation is its own kind of event, named in every language", () => {
  const { state, command, events } = liberation();
  const freed = events.find((e) => e.kind === "LIBERATION")!;
  assert.equal(freed.target, "Austria");
  assert.equal(freed.actor, "France");
  assert.equal(get(state, "Austria").master, null);
  assert.equal(eventTitle(freed, "en"), "France liberated Austria");
  assert.doesNotMatch(eventTitle(freed, "ja"), /Austria|France/);
  // The battle is still the command's last event.
  assert.ok(events.at(-1)!.battle);

  const outcome = describeOutcome(command, events, "France", "en");
  assert.ok(
    outcome.lines.includes("You liberated Austria: +2 victory points."),
  );
  const cards = projectorNotices(redactFor(state, null, false), 0, "en");
  assert.ok(
    cards.some(
      (n) =>
        n.title === "Liberation" && n.headline === "France liberated Austria",
    ),
  );
  // France's other devices hear about the liberation, not a second "Attack".
  const team = getNotices(redactFor(state, "France", false), "France", "en")
    .filter((n) => n.kind === "team")
    .map((n) => n.message);
  assert.ok(team.includes("France liberated Austria"));
  assert.ok(!team.some((m) => m.startsWith("Attack")));
});

/** Starts round 1 with the oil world event. */
function oilRound() {
  let s = initialState(3);
  s.countries = s.countries.filter((c) => ["UK", "France"].includes(c.name));
  const oil = EVENT_DECK.findIndex((e) => e.code === "OIL") + 1;
  s = teacher(s, { type: "START" }, queue(oil, 1));
  return s;
}

test("an oil find is its own kind of event and never mistaken for the world event", () => {
  const s = oilRound(),
    lucky = s.countries[0].name;
  const found = s.events.find((e) => e.kind === "OIL")!;
  assert.equal(found.target, lucky);
  assert.match(eventTitle(found, "en"), /^Oil discovered in /);
  const start = projectorNotices(redactFor(s, null, false), 0, "en").filter(
    (n) => n.kind === "news",
  );
  assert.equal(start.length, 1);
  assert.equal(
    start[0].headline,
    EVENT_DECK.find((e) => e.code === "OIL")!.name_en,
  );
});

test("events saved before they had a kind get one when the game is loaded", () => {
  // As a game saved before Rules v4 would hold them: no kind, no battle data.
  const strip = (s: State) => {
    const old = JSON.parse(JSON.stringify(s)) as State;
    for (const e of old.events) {
      delete e.battle;
      if (e.kind === "LIBERATION" || e.kind === "OIL") {
        delete e.kind;
        delete e.target;
      }
    }
    return old;
  };
  const liberated = reconcile(strip(liberation().state), now),
    freed = liberated.events.find((e) => e.kind === "LIBERATION")!;
  assert.equal(freed.target, "Austria");
  // A battle saved without battle data is not taken for a liberation.
  assert.equal(
    liberated.events.filter((e) => e.kind === "LIBERATION").length,
    1,
  );

  const oil = oilRound(),
    upgraded = reconcile(strip(oil), now),
    found = upgraded.events.find((e) => e.kind === "OIL")!;
  assert.equal(found.target, oil.countries[0].name);
  // Every other event is left exactly as it was.
  assert.deepEqual(
    upgraded.events.filter((e) => e.kind !== "OIL"),
    oil.events.filter((e) => e.kind !== "OIL"),
  );
});
