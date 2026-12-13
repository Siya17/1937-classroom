import { test } from "node:test";
import assert from "node:assert/strict";
import { get, world, act, teacher } from "./helpers-v4";
import {
  initialState,
  projectedRoundScore,
  redactFor,
  type State,
} from "../src/lib/classroom";
import { tryDecision, createPractice } from "../src/lib/practice";
import { crossBloc } from "../src/lib/rules";
import { suggestions } from "../src/lib/suggestions";
import { bulletins, awards } from "../src/lib/bulletins";
import { standings } from "../src/lib/board";

function deal(s: State, from: string, to: string, action = "TRADE") {
  const next = act(s, { type: "PROPOSE", action, target: to }, from);
  return act(
    next,
    { type: "ACCEPT", proposalId: next.proposals.at(-1)!.id },
    to,
  );
}
test("every country can practise both paths in private with a cross-group partner", () => {
  for (const c of initialState().countries) {
    const { state, other } = createPractice(c.name);
    assert.ok(crossBloc(c.name, other));
    for (const trade of [false, true]) {
      const result = tryDecision(c.name, trade, 10),
        after = get(result, c.name);
      assert.equal(after.dip, c.dip - (trade ? 1 : 2));
      assert.equal(after.econ, c.econ + (trade ? 1 : 2));
      assert.equal(result.tension, trade ? 2 : 3);
      assert.equal(after.vp, 0);
      assert.equal(get(state, c.name).used, 0);
      assert.equal(state.events.length, 0);
    }
  }
});
test("all medal recipients come from distinct eligible rounds or partners, without changing scores", () => {
  let s = world("UK", "Japan", "France");
  get(s, "France").dip = 10;
  s = deal(s, "UK", "Japan");
  assert.equal(bulletins(s, "en").length, 1);
  assert.match(bulletins(s, "en")[0].detail, /Peacemaker/);
  s = deal(s, "UK", "Japan", "ALLIANCE");
  assert.deepEqual(
    awards(s).map((a) => a.medal),
    ["peace", "peace"],
  );
  for (const r of [2, 3]) {
    s.round = r;
    for (const c of s.countries) c.used = 0;
    if (r === 2) s = deal(s, "France", "UK");
    for (let i = 0; i < r - 1; i++)
      s = act(s, { type: "ORDER", action: "BUILD_ECON" }, "France", () => 1);
    if (r === 2) assert.ok(!awards(s).some((a) => a.medal === "builder"));
  }
  const before = structuredClone(s);
  const medals = awards(redactFor(s, "Japan", false));
  assert.deepEqual(medals, awards(s));
  assert.equal(
    medals.filter((a) => a.medal === "diplomat" && a.country === "UK").length,
    1,
  );
  assert.equal(
    medals.filter((a) => a.medal === "builder" && a.country === "France")
      .length,
    1,
  );
  assert.deepEqual(s, before);
  assert.deepEqual(standings(s.countries), standings(before.countries));
});
test("no medals for zero tension or capped development, no leaks of pending offers or teacher notes", () => {
  let s = world("France", "UK", "Japan");
  s.tension = 0;
  s = teacher(s, {
    type: "ADJUST",
    resource: "econ",
    target: "France",
    delta: 10,
    reason: "private note",
  });
  s = act(s, { type: "PROPOSE", action: "TRADE", target: "Japan" }, "France");
  assert.equal(bulletins(s, "en").length, 0);
  s = act(s, { type: "ACCEPT", proposalId: s.proposals[0].id }, "Japan");
  for (const r of [1, 2]) {
    s.round = r;
    get(s, "France").used = 0;
    s = act(
      s,
      { type: "ORDER", action: "BUILD_ECON", confirmNoGain: true },
      "France",
    );
  }
  assert.deepEqual(awards(s), []);
});
test("advisers protect held costs, honour limits and prefer answerable offers", () => {
  let s = world("France", "UK", "Japan");
  const c = get(s, "UK");
  c.dip = 2;
  c.econ = 14;
  s = act(s, { type: "PROPOSE", action: "TRADE", target: "France" }, "UK");
  assert.ok(!suggestions(s, get(s, "UK")).some((m) => m.id === "BUILD_ECON"));
  const advice = suggestions(s, get(s, "France"));
  assert.equal(advice[0].offer, s.proposals[0].id);
  const snapshot = structuredClone(s);
  for (const round of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const state = { ...s, round, totalRounds: 9 };
    assert.ok(suggestions(state, get(s, "Japan")).length > 0);
  }
  assert.deepEqual(s, snapshot);
});
test("a third ally and the final peace threshold are valued exactly as in play, including permanent war", () => {
  for (const generalWar of [false, true]) {
    let s = world("UK", "France", "USA", "Japan");
    s.alliances = [
      ["France", "UK"],
      ["UK", "USA"],
    ];
    s.tension = 5;
    s.generalWar = generalWar;
    s.round = s.totalRounds;
    s = act(s, { type: "PROPOSE", action: "ALLIANCE", target: "UK" }, "Japan");
    const c = get(s, "UK"),
      advice = suggestions(s, c)[0];
    assert.equal(advice.offer, s.proposals[0].id);
    const done = act(s, { type: "ACCEPT", proposalId: advice.offer }, "UK");
    assert.equal(advice.tension, 4);
    assert.equal(advice.low, projectedRoundScore(get(done, "UK"), done));
    assert.equal(advice.low - projectedRoundScore(c, s), generalWar ? 1 : 3);
    assert.deepEqual(
      done.events.at(-1)?.changes?.find((d) => d.country === "UK")?.estimate,
      [projectedRoundScore(c, s), advice.low],
    );
  }
});
