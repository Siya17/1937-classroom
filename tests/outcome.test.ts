import { test } from "node:test";
import assert from "node:assert/strict";
import { describeOutcome, changeLines } from "../src/lib/outcome";
import { TENSION, WAR_RESULT } from "../src/lib/rules";
import { world, run, queue, get } from "./helpers-v4";

test("a full-success build names the roll and the gain", () => {
  const r = run(
    world("UK", "France"),
    { type: "ORDER", action: "BUILD_ECON" },
    "UK",
    queue(7),
  );
  const o = describeOutcome(r.command, r.events, "UK", "en");
  assert.equal(o.spotlight, true);
  assert.equal(o.tone, "good");
  assert.equal(o.headline, "Success: +2 economy");
  assert.ok(
    o.lines.some((l) =>
      /Die roll 7 on a 10-sided die \(4 or more gives \+2\)/.test(l),
    ),
  );
  assert.ok(o.lines.includes("Economy 8 → 10"), o.lines.join(" | "));
});

test("a low roll still reports the smaller gain", () => {
  const r = run(
    world("UK", "France"),
    { type: "ORDER", action: "BUILD_ECON" },
    "UK",
    queue(1),
  );
  const o = describeOutcome(r.command, r.events, "UK", "en");
  assert.equal(o.tone, "info");
  assert.equal(o.headline, "+1 economy");
});

test("a won battle reports the score, both sides' losses and tension", () => {
  const s = world("Germany", "Austria");
  const r = run(
    s,
    { type: "ORDER", action: "WAR", target: "Austria" },
    "Germany",
    queue(6, 1),
  );
  const o = describeOutcome(r.command, r.events, "Germany", "en");
  assert.equal(o.tone, "good");
  assert.match(o.headline, /^Victory! \d+ to \d+$/);
  assert.ok(
    o.lines.some((l) => l.startsWith("Dice: you rolled 6, Austria rolled 1")),
  );
  assert.ok(o.lines.some((l) => l.startsWith("Austria: ")));
  assert.ok(
    o.lines.some((l) => l === `Victory points 0 → ${WAR_RESULT.victoryPoints}`),
    o.lines.join(" | "),
  );
  assert.ok(o.lines.some((l) => /^World tension 3 → \d+$/.test(l)));
});

test("a lost battle says who held and what the defender gains", () => {
  const s = world("Germany", "UK");
  const r = run(
    s,
    { type: "ORDER", action: "WAR", target: "UK" },
    "Germany",
    queue(1, 6),
  );
  const o = describeOutcome(r.command, r.events, "Germany", "en");
  assert.equal(o.tone, "bad");
  assert.match(o.headline, /^Defeat: United Kingdom held, \d+ to \d+$/);
  assert.ok(
    o.lines.includes(
      `United Kingdom gains ${WAR_RESULT.defenderPoints} victory points.`,
    ),
  );
  assert.ok(o.lines.includes(`World tension 3 → ${3 + TENSION.warLost}`));
});

test("caught spies and successful sabotage read differently", () => {
  const caught = run(
    world("Germany", "UK"),
    { type: "ORDER", action: "SPY", target: "UK" },
    "Germany",
    queue(1),
  );
  const a = describeOutcome(caught.command, caught.events, "Germany", "en");
  assert.equal(a.tone, "bad");
  assert.equal(a.headline, "Your agents were caught");
  const hit = run(
    world("Germany", "UK"),
    { type: "ORDER", action: "SPY", target: "UK" },
    "Germany",
    queue(9, 1),
  );
  const b = describeOutcome(hit.command, hit.events, "Germany", "en");
  assert.equal(b.tone, "good");
  assert.equal(b.headline, "Sabotage succeeded");
  assert.ok(b.lines.some((l) => l.startsWith("United Kingdom: ")));
});

test("diplomacy outcomes: sending is a corner card, accepting a centre card", () => {
  const sent = run(
    world("UK", "France"),
    { type: "PROPOSE", action: "TRADE", target: "France" },
    "UK",
  );
  const a = describeOutcome(sent.command, sent.events, "UK", "en");
  assert.equal(a.spotlight, false);
  assert.equal(a.headline, "Proposal sent to France");
  assert.match(a.lines[0], /holds 1 of your team actions/);

  const accepted = run(
    sent.state,
    { type: "ACCEPT", proposalId: sent.state.proposals[0].id },
    "France",
  );
  const b = describeOutcome(
    accepted.command,
    accepted.events,
    "France",
    "en",
    accepted.state.proposals,
  );
  assert.equal(b.spotlight, true);
  assert.equal(b.headline, "Trade agreed: both countries gain 1 economy");
  const france = get(sent.state, "France");
  assert.ok(b.lines.includes(`Economy ${france.econ} → ${france.econ + 1}`));
});

test("an accepted alliance is named as one even when political power is full", () => {
  const s = world("UK", "France");
  get(s, "UK").pol = 15; // already at the cap, so it cannot rise
  const sent = run(
    s,
    { type: "PROPOSE", action: "ALLIANCE", target: "UK" },
    "France",
  );
  const accepted = run(
    sent.state,
    { type: "ACCEPT", proposalId: sent.state.proposals[0].id },
    "UK",
  );
  const o = (proposals = accepted.state.proposals) =>
    describeOutcome(accepted.command, accepted.events, "UK", "en", proposals);
  assert.equal(
    o().headline,
    "Alliance formed: both countries gain 1 political power",
  );
  // Without the offer to look at, it does not guess.
  assert.equal(o([]).headline, "Agreement signed");
});

test("a command that changed nothing visible is a quiet corner card", () => {
  const o = describeOutcome(
    { type: "ORDER", action: "BUILD_ECON" },
    [],
    "UK",
    "en",
  );
  assert.equal(o.spotlight, false);
  assert.equal(o.headline, "Update recorded");
});

test("change lines skip resources that did not move", () => {
  const before = { econ: 6, mil: 3, pol: 4, dip: 2, vp: 1, master: null },
    after = { ...before, mil: 1, vp: 3 };
  assert.deepEqual(changeLines(before, after, "en"), [
    "Military strength 3 → 1",
    "Victory points 1 → 3",
  ]);
});
