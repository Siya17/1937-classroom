import test from "node:test";
import assert from "node:assert/strict";
import { initialState, redactFor, upgradeState } from "../src/lib/classroom";
import { EVENT_DECK } from "../src/lib/gameEngine";
import {
  development,
  fixedGains,
  emptyTrade,
  noBenefit,
} from "../src/lib/decision";
import { worldEventEffect, worldTensionChange } from "../src/lib/notifications";
import { tryDecision } from "../src/lib/practice";
import { costs, unavailable } from "../src/lib/presentation";
import { world, get, teacher, act, queue } from "./helpers-v4";

const develop = { type: "ORDER", action: "BUILD_ECON" };
const special = { type: "ORDER", action: "SPECIAL" };
test("practice and live development share every possible outcome", () => {
  for (let roll = 1; roll <= 10; roll++) {
    const s = world("UK", "Japan"),
      p = tryDecision("UK", false, roll);
    const preview = development(get(s, "UK"), "BUILD_ECON")!;
    const live = act(s, develop, "UK", queue(roll));
    assert.equal(preview.chance, 70);
    for (const room of [p, live]) {
      const c = get(room, "UK");
      assert.deepEqual([c.econ, c.dip, c.vp], [roll >= 4 ? 10 : 9, 5, 0]);
      assert.deepEqual(room.events.at(-1)?.draws, [roll]);
      assert.deepEqual(room.events.at(-1)?.changes?.[0].estimate, [
        1,
        roll >= 4 ? 3 : 2,
      ]);
    }
  }
});
test("a capped action requires confirmation and never bypasses affordability", () => {
  const s = world("UK", "Japan"),
    uk = get(s, "UK");
  uk.econ = 13;
  assert.equal(get(act(s, develop, "UK", queue(4)), "UK").econ, 15);
  uk.econ = 14;
  assert.equal(noBenefit(uk, "BUILD_ECON"), false);
  assert.equal(get(act(s, develop, "UK", queue()), "UK").econ, 15);
  uk.econ = 15;
  assert.throws(() => act(s, develop, "UK", queue()), { code: "NO_GAIN" });
  assert.deepEqual([uk.used, uk.dip], [0, 7]);
  const confirmed = { ...develop, confirmNoGain: true };
  const c = get(act(s, confirmed, "UK", queue()), "UK");
  assert.deepEqual([c.used, c.dip, c.econ], [1, 5, 15]);
  uk.dip = 1;
  assert.throws(() => act(s, confirmed, "UK"), {
    code: "INSUFFICIENT_RESOURCE",
  });
});
test("Poland pays even with no gain and cannot consume its power at zero economy", () => {
  const s = world("Poland", "UK"),
    c = get(s, "Poland");
  c.econ = 0;
  c.mil = 15;
  assert.deepEqual(costs("SPECIAL", c), { econ: 1 });
  assert.match(unavailable(s, c, "SPECIAL", "en"), /need 1/i);
  assert.throws(() => act(s, { ...special, confirmNoGain: true }, "Poland"), {
    code: "INSUFFICIENT_RESOURCE",
  });
  assert.equal(c.special, false);
  assert.equal(c.used, 0);
  c.econ = 1;
  assert.throws(() => act(s, special, "Poland"), { code: "NO_GAIN" });
  const paid = get(
    act(s, { ...special, confirmNoGain: true }, "Poland"),
    "Poland",
  );
  assert.deepEqual([paid.econ, paid.mil, paid.special], [0, 15, true]);
});
test("partial gains and additional effects are valuable", () => {
  const s = world("UK", "Czech");
  const uk = get(s, "UK");
  uk.dip = 14;
  assert.deepEqual(fixedGains(uk, "SPECIAL"), [{ resource: "dip", amount: 1 }]);
  assert.equal(get(act(s, special, "UK"), "UK").dip, 15);
  uk.econ = 15;
  uk.pol = 14;
  assert.deepEqual(
    fixedGains(uk, "REBUILD")?.map((v) => v.amount),
    [0, 1],
  );
  get(s, "Czech").mil = 15;
  assert.equal(noBenefit(get(s, "Czech"), "SPECIAL"), false);
  assert.equal(act(s, special, "Czech").effects[0].amount, 2);
});
test("trade checks for shared benefits and payment by both sides", () => {
  let s = world("UK", "Japan");
  const a = get(s, "UK"),
    b = get(s, "Japan");
  a.econ = b.econ = 15;
  assert.equal(emptyTrade(s, a, b), false);
  s.tension = 0;
  b.econ = 14;
  assert.equal(emptyTrade(s, a, b), false);
  b.econ = 15;
  assert.equal(emptyTrade(s, a, b), true);
  s = act(s, { type: "PROPOSE", action: "TRADE", target: "Japan" }, "UK");
  const accept = { type: "ACCEPT", proposalId: s.proposals[0].id };
  assert.throws(() => act(s, accept, "Japan"), { code: "NO_GAIN" });
  const confirmed = { ...accept, confirmNoGain: true };
  assert.equal(get(act(s, confirmed, "Japan"), "UK").dip, 6);
  get(s, "UK").dip = 0;
  assert.throws(() => act(s, confirmed, "Japan"), {
    code: "INSUFFICIENT_RESOURCE",
  });
  assert.equal(get(s, "Japan").used, 0);
});
test("all ten cards appear once per deck, including across saved rounds", () => {
  let s = initialState(12);
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    s = teacher(s, { type: "START" }, () => 1);
    seen.push(s.event!);
    assert.equal(
      s.events.find((e) => e.round === s.round && e.worldDraw)?.worldDraw
        ?.choices,
      10 - (i % 10),
    );
    s = teacher(s, { type: "PAUSE" }, queue());
    s = teacher(
      upgradeState(JSON.parse(JSON.stringify(s))),
      { type: "RESUME" },
      queue(),
    );
    assert.equal(s.event, seen[i]);
    s = teacher(s, { type: "CLOSE" }, queue());
  }
  assert.deepEqual(
    seen.slice(0, 10),
    EVENT_DECK.map((e) => e.code),
  );
  assert.deepEqual(seen.slice(10), seen.slice(0, 2));
});
test("legacy games keep independent draws and old lobbies can start fresh", () => {
  let s = initialState(3);
  delete s.usedEvents;
  s = teacher(s, { type: "START" }, queue(1));
  assert.deepEqual(s.usedEvents, ["CRASH"]);
  delete s.usedEvents;
  s = teacher(s, { type: "CLOSE" }, queue());
  s = teacher(s, { type: "START" }, queue(1));
  assert.equal(s.event, "CRASH");
  assert.equal(s.usedEvents, undefined);
});
test("the oil award is separate from the standing penalty and peace shows tension", () => {
  const s = initialState();
  s.generalWar = true;
  const oil = teacher(s, { type: "START" }, queue(8, 1));
  const c = oil.countries[0].name;
  const lines = worldEventEffect(oil, c, "en");
  assert.equal(lines.length, 2);
  assert.match(lines[1], /General war/);
  assert.equal(
    oil.events.filter((e) =>
      e.changes?.some(
        (ch) => ch.country === c && ch.after.econ > ch.before.econ,
      ),
    ).length,
    1,
  );
  const peace = teacher(initialState(), { type: "START" }, queue(4));
  assert.deepEqual(worldTensionChange(peace, "en"), ["World tension 3 → 2"]);
});
test("a successful spy draw on an empty resource reports zero without exposing the sender", () => {
  const s = world("UK", "Japan");
  get(s, "Japan").econ = 0;
  const result = act(
    s,
    { type: "ORDER", action: "SPY", target: "Japan" },
    "UK",
    queue(7, 1),
  );
  const seen = redactFor(result, "Japan", false).events.at(-1)!;
  assert.equal(seen.actor, undefined);
  assert.deepEqual(seen.draws, []);
  assert.match(seen.message.en, /0 Economy/);
  assert.deepEqual(result.events[0].draws, [7, 1]);
});
