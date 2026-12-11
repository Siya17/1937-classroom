import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState } from "../src/lib/classroom";
import { roundRecap } from "../src/lib/recap";
import { EVENT_DECK } from "../src/lib/gameEngine";
import { WAR_RESULT, peaceBonus } from "../src/lib/rules";
import { world, act, teacher, queue, get } from "./helpers-v4";

const peaceful = () => EVENT_DECK.findIndex((e) => e.code === "PEACE") + 1;

test("round 1 is measured from the starting values", () => {
  let s = world("UK", "France");
  s = act(s, { type: "ORDER", action: "BUILD_ECON" }, "UK", queue(7));
  s = teacher(s, { type: "CLOSE" });
  const r = roundRecap(s, "UK")!;
  assert.equal(r.round, 1);
  assert.equal(r.final, false);
  const uk = get(world("UK"), "UK");
  assert.deepEqual(
    [r.start.econ, r.start.dip, r.start.vp],
    [uk.econ, uk.dip, 0],
  );
  assert.deepEqual([r.end.econ, r.end.dip], [uk.econ + 2, uk.dip - 2]);
  assert.equal(r.duringPlay, 0);
  assert.equal(r.atClose, s.summaries[0].scores.UK);
  assert.equal(r.total, r.atClose);
  const b = r.breakdown!;
  assert.equal(b.survival + b.primary + b.secondary + b.peace, r.atClose);
  assert.equal(r.of, 2);
});

test("points won in battle count as during play, apart from the close award", () => {
  let s = world("Germany", "Austria");
  s = act(
    s,
    { type: "ORDER", action: "WAR", target: "Austria" },
    "Germany",
    queue(6, 1),
  );
  s = teacher(s, { type: "CLOSE" });
  const r = roundRecap(s, "Germany")!;
  assert.equal(r.duringPlay, WAR_RESULT.victoryPoints);
  assert.equal(r.total, WAR_RESULT.victoryPoints + r.atClose);
  assert.ok(r.highlights.some((e) => e.battle?.attacker === "Germany"));
  // The defender's recap shows the same battle.
  const austria = roundRecap(s, "Austria")!;
  assert.ok(austria.highlights.some((e) => e.battle?.defender === "Austria"));
  assert.ok(austria.end.econ < austria.start.econ);
});

test("later rounds start from the previous round's close", () => {
  let s = world("UK", "France");
  s = teacher(s, { type: "CLOSE" });
  const afterOne = s.summaries[0].resources.UK;
  s = teacher(s, { type: "START" }, peaceful);
  s = act(s, { type: "ORDER", action: "BUILD_ECON" }, "UK", queue(1));
  s = teacher(s, { type: "CLOSE" });
  const r = roundRecap(s, "UK")!;
  assert.equal(r.round, 2);
  assert.equal(r.start.econ, afterOne.econ);
  assert.equal(r.start.vp, afterOne.vp);
  // An earlier round can still be looked up.
  assert.equal(roundRecap(s, "UK", 1)!.end.econ, afterOne.econ);
});

test("the final round's close award includes the peace bonus", () => {
  let s = initialState(1);
  s.countries = s.countries.filter((c) => ["UK", "France"].includes(c.name));
  s.phase = "RUNNING";
  s.round = 1;
  s.deadline = 200000;
  s = teacher(s, { type: "CLOSE" });
  const r = roundRecap(s, "UK")!;
  assert.equal(r.final, true);
  assert.equal(r.breakdown!.peace, peaceBonus(s.tension, false));
  assert.equal(
    r.breakdown!.survival +
      r.breakdown!.primary +
      r.breakdown!.secondary +
      r.breakdown!.peace,
    r.atClose,
  );
});

test("there is no recap before the first round closes", () => {
  assert.equal(roundRecap(world("UK"), "UK"), null);
  assert.equal(get(world("UK"), "UK").vp, 0);
});
