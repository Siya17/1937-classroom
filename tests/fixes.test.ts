import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  execute,
  effectivePhase,
  redactFor,
  treatyAcceptanceError,
  type State,
  type Command,
} from "../src/lib/classroom";
import { RuleError, allianceCost } from "../src/lib/rules";
import { friendlyError, localizeError } from "../src/lib/presentation";

const now = 100000;
function running() {
  const s = initialState();
  s.countries = s.countries.filter((c) =>
    ["Germany", "Japan", "UK", "USA"].includes(c.name),
  );
  s.phase = "RUNNING";
  s.round = 1;
  s.deadline = now + 10000;
  return s;
}
function act(s: State, cmd: Command, actor = "Germany") {
  return execute(s, { ...cmd, round: s.round }, actor, false, now, (n) => n);
}
function teacher(s: State, cmd: Command) {
  return execute(s, cmd, null, true, now, (n) => n);
}
function failure(fn: () => unknown): RuleError {
  try {
    fn();
  } catch (e) {
    assert.ok(e instanceof RuleError, "expected a RuleError");
    return e;
  }
  assert.fail("expected the command to be rejected");
}
const get = (s: State, name: string) =>
  s.countries.find((c) => c.name === name)!;

// --- bug 1: pending offers must not leak through the event log ---
test("a third team never sees a pending offer or its event", () => {
  const s = act(running(), {
    type: "PROPOSE",
    action: "ALLIANCE",
    target: "UK",
  });
  const sees = (viewer: string | null, isTeacher = false) => {
    const v = redactFor(s, viewer, isTeacher);
    return {
      proposals: v.proposals.length,
      events: v.events.filter((e) => e.category === "TREATY").length,
    };
  };
  assert.deepEqual(sees("Japan"), { proposals: 0, events: 0 });
  assert.deepEqual(sees("Germany"), { proposals: 1, events: 1 });
  assert.deepEqual(sees("UK"), { proposals: 1, events: 1 });
  assert.deepEqual(sees(null, true), { proposals: 1, events: 1 });
  assert.doesNotMatch(
    JSON.stringify(redactFor(s, "Japan", false)),
    /ALLIANCE|"UK"\s*,\s*"Germany"|proposal-/,
  );
});

test("declines stay private, accepted agreements are public", () => {
  let s = act(running(), { type: "PROPOSE", action: "TRADE", target: "UK" });
  s = act(s, { type: "DECLINE", proposalId: s.proposals[0].id }, "UK");
  assert.equal(
    redactFor(s, "Japan", false).events.filter((e) => e.category === "TREATY")
      .length,
    0,
  );
  assert.equal(
    redactFor(s, "Germany", false).events.filter((e) => e.category === "TREATY")
      .length,
    2,
  );
  s = act(s, { type: "PROPOSE", action: "TRADE", target: "UK" });
  s = act(s, { type: "ACCEPT", proposalId: s.proposals[1].id }, "UK");
  const publicTreaties = redactFor(s, "Japan", false).events.filter(
    (e) => e.category === "TREATY",
  );
  assert.equal(publicTreaties.length, 1);
  assert.equal(publicTreaties[0].command?.type, "ACCEPT");
});

test("redaction does not change the stored state", () => {
  const s = act(running(), { type: "PROPOSE", action: "TRADE", target: "UK" });
  const before = structuredClone(s);
  redactFor(s, "Japan", false);
  assert.deepEqual(s, before);
});

// --- bug 3: the error names the team that is actually short ---
test("accepting blames the proposer when the proposer cannot pay", () => {
  const s = act(running(), { type: "PROPOSE", action: "TRADE", target: "UK" });
  get(s, "Germany").dip = 0;
  const err = failure(() =>
    act(s, { type: "ACCEPT", proposalId: s.proposals[0].id }, "UK"),
  );
  assert.equal(err.code, "INSUFFICIENT_RESOURCE");
  assert.equal(err.params.country, "Germany");
  assert.equal(err.params.resource, "dip");
  const text = friendlyError(err, "en");
  assert.match(text, /^Germany · Needs 1 diplomatic influence \(has 0\)/);
  assert.doesNotMatch(text, /\byou\b/i);
});

test("accepting blames the proposer when the proposer is out of actions", () => {
  const s = act(running(), { type: "PROPOSE", action: "TRADE", target: "UK" });
  get(s, "Germany").used = 2;
  const err = failure(() =>
    act(s, { type: "ACCEPT", proposalId: s.proposals[0].id }, "UK"),
  );
  assert.equal(err.code, "NO_ACTIONS");
  assert.equal(err.params.country, "Germany");
  assert.match(friendlyError(err, "en"), /^Germany · No team actions left/);
});

test("the accepting team's own shortage is still reported as theirs", () => {
  const poor = act(running(), {
    type: "PROPOSE",
    action: "TRADE",
    target: "UK",
  });
  get(poor, "UK").dip = 0;
  assert.equal(
    failure(() =>
      act(poor, { type: "ACCEPT", proposalId: poor.proposals[0].id }, "UK"),
    ).code,
    "INSUFFICIENT_RESOURCE",
  );
  const busy = act(running(), {
    type: "PROPOSE",
    action: "TRADE",
    target: "UK",
  });
  get(busy, "UK").used = 2;
  assert.equal(
    failure(() =>
      act(busy, { type: "ACCEPT", proposalId: busy.proposals[0].id }, "UK"),
    ).code,
    "NO_ACTIONS",
  );
});

test("the inbox pre-check names the team that is short before anything is sent", () => {
  const s = act(running(), { type: "PROPOSE", action: "TRADE", target: "UK" });
  const germany = get(s, "Germany"),
    uk = get(s, "UK");
  germany.used = 2;
  assert.match(
    friendlyError(treatyAcceptanceError(s, germany, uk, "TRADE"), "en"),
    /^Germany · No team actions left/,
  );
  germany.used = 0;
  germany.dip = 0;
  assert.match(
    friendlyError(treatyAcceptanceError(s, germany, uk, "TRADE"), "en"),
    /^Germany · Needs 1 diplomatic influence \(has 0\)/,
  );
});

// --- fragile code: error codes no longer depend on message wording ---
test("rule errors carry explicit codes", () => {
  const s = running();
  assert.equal(
    failure(
      () =>
        execute(s, { type: "SYNC" }, null, true, now, (n) => n) &&
        execute(
          s,
          { type: "ORDER", action: "BUILD_MIL", round: 5 },
          "Germany",
          false,
          now,
          (n) => n,
        ),
    ).code,
    "STALE_ROUND",
  );
  const lobby = initialState();
  assert.equal(
    failure(() =>
      execute(
        lobby,
        { type: "ORDER", action: "BUILD_MIL", round: 0 },
        "Germany",
        false,
        now,
        (n) => n,
      ),
    ).code,
    "ROUND_CLOSED",
  );
  const used = act(running(), { type: "ORDER", action: "SPECIAL" });
  assert.equal(
    failure(() => act(used, { type: "ORDER", action: "SPECIAL" })).code,
    "SPECIAL_USED",
  );
  const spent = act(act(running(), { type: "ORDER", action: "BUILD_MIL" }), {
    type: "ORDER",
    action: "BUILD_POL",
  });
  assert.equal(
    failure(() => act(spent, { type: "ORDER", action: "BUILD_DIP" })).code,
    "NO_ACTIONS",
  );
  const maxed = act(running(), {
    type: "PROPOSE",
    action: "TRADE",
    target: "UK",
  });
  get(maxed, "Germany").used = 2;
  assert.equal(
    failure(() =>
      act(maxed, { type: "PROPOSE", action: "ALLIANCE", target: "Japan" }),
    ).code,
    "NO_ACTIONS",
  );
});

test("ideology rules compare the enum, not label text", () => {
  assert.equal(allianceCost("Germany", "Japan"), 1);
  assert.equal(allianceCost("UK", "France"), 1);
  assert.equal(allianceCost("Germany", "UK"), 2);
  assert.equal(allianceCost("Germany", "USSR"), 2);
  assert.equal(allianceCost("Germany", "Turkey"), 1);
  assert.equal(allianceCost("Iran", "USSR"), 1);
  // Event deck index 4 is WINTER, 5 is STRIKES.
  const start = (draw: number) => {
    const s = initialState(2);
    return execute(s, { type: "START" }, null, true, now, () => draw);
  };
  const base = initialState();
  const winter = start(5);
  assert.equal(winter.event, "WINTER");
  for (const [name, expected] of [
    ["Germany", -1],
    ["USSR", -1],
    ["UK", 0],
    ["Turkey", 0],
  ] as const)
    assert.equal(get(winter, name).mil - get(base, name).mil, expected, name);
  const strikes = start(6);
  assert.equal(strikes.event, "STRIKES");
  for (const [name, expected] of [
    ["UK", -1],
    ["China", -1],
    ["Germany", 0],
    ["USSR", 0],
    ["Iran", 0],
  ] as const)
    assert.equal(get(strikes, name).pol - get(base, name).pol, expected, name);
});

// --- bug 8: blank or zero adjustments are rejected ---
test("teacher adjustments must be a non-zero whole number", () => {
  const adjust = (delta: number) =>
    teacher(running(), {
      type: "ADJUST",
      target: "Germany",
      resource: "econ",
      delta,
      reason: "catch-up",
    });
  assert.throws(() => adjust(0), /non-zero/);
  assert.throws(() => adjust(1.5), /non-zero/);
  assert.throws(() => adjust(16), /non-zero/);
  assert.equal(get(adjust(2), "Germany").econ, 8);
  assert.equal(get(adjust(-2), "Germany").econ, 4);
});

// --- bug 9: saved-game list shows the real phase ---
test("effective phase settles an expired round without mutating it", () => {
  const s = running();
  s.totalRounds = 3;
  const before = structuredClone(s);
  assert.equal(effectivePhase(s, now), "RUNNING");
  assert.equal(effectivePhase(s, now + 20000), "BETWEEN_ROUNDS");
  s.round = 3;
  assert.equal(effectivePhase(s, now + 20000), "FINISHED");
  s.round = before.round;
  assert.deepEqual(s, before);
  s.phase = "PAUSED";
  s.deadline = null;
  assert.equal(effectivePhase(s, now + 99999), "PAUSED");
  assert.equal(effectivePhase(initialState(), now), "LOBBY");
});

// --- fragile code: bilingual server messages are shown in one language ---
test("bilingual server messages follow the chosen language", () => {
  const message = "Incorrect team code / チームコードが違います";
  assert.equal(localizeError(message, "en"), "Incorrect team code");
  assert.equal(localizeError(message, "ja"), "チームコードが違います");
  assert.equal(localizeError(message, "dual"), message);
  assert.equal(localizeError("Request failed", "ja"), "Request failed");
});
