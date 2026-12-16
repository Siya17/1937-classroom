import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classroomPreset,
  execute,
  projectedPeace,
  projectedRoundScore,
  closeRound,
  settleClock,
  canJoin,
  canDeleteGame,
  type State,
} from "../src/lib/classroom";
import { suggestions } from "../src/lib/suggestions";
import { get, world, now } from "./helpers-v4";

const host = (s: State, type: string, time: number) =>
  execute(s, { type, round: s.round }, null, true, time, () => 1);

test("a scheduled stop survives an expired timer and lasts only one recap", () => {
  const s = host(classroomPreset(), "START", now);
  const end = s.deadline!;
  const scheduled = host(s, "HOLD_AFTER_ROUND", now);
  assert.equal(scheduled.deadline, end);
  const held = settleClock(scheduled, end + 60000, () => assert.fail());
  assert.equal(held.phase, "BETWEEN_ROUNDS");
  assert.equal(held.deadline, null);
  assert.equal(held.remaining, 15);
  assert.ok(canDeleteGame(held));
  const next = host(held, "START", end + 70000);
  assert.equal(next.round, 2);
  assert.equal(host(next, "CLOSE", end + 71000).deadline, end + 86000);
  const cancelled = host(scheduled, "CANCEL_HOLD", now);
  const timed = host(cancelled, "CLOSE", now);
  assert.equal(timed.deadline, now + 15000);
  assert.ok(!canDeleteGame(timed));
  assert.ok(!canDeleteGame(s));
  assert.ok(canDeleteGame(host(s, "PAUSE", now)));
});

test("late joining is a teacher choice and closes for the next round", () => {
  const s = host(classroomPreset(), "START", now);
  assert.equal(canJoin(s, now), false);
  for (const type of [
    "OPEN_JOINING",
    "CLOSE_JOINING",
    "HOLD_AFTER_ROUND",
    "CANCEL_HOLD",
    "FINISH",
  ])
    assert.throws(
      () => execute(s, { type, round: 1 }, "UK", false, now, () => 1),
      /Teacher/,
    );
  const open = host(s, "OPEN_JOINING", now);
  assert.equal(open.locked, true);
  assert.ok(canJoin(open, now));
  assert.ok(!canJoin(open, open.deadline!));
  const paused = host(open, "PAUSE", now);
  assert.ok(canJoin(paused, now));
  assert.ok(!canJoin(host(paused, "CLOSE_JOINING", now), now));
  const recap = host(paused, "CLOSE", now);
  assert.ok(canJoin(recap, now));
  assert.ok(!canJoin(host(recap, "START", now), now));
  assert.ok(!canJoin(host(recap, "FINISH", now), now));
});

test("finishing a recap gives the same results as a scheduled final round, without a second tribute or score", () => {
  for (const tension of [3, 6, 9]) {
    const s = world("France", "UK");
    get(s, "UK").master = "France";
    s.tension = tension;
    assert.throws(() => host(s, "FINISH", now));
    const expected = host({ ...s, totalRounds: 1 }, "CLOSE", now);
    const recap = host(s, "CLOSE", now);
    assert.ok(canDeleteGame(recap));
    const final = host(recap, "FINISH", now + 1000);
    assert.deepEqual(final.countries, expected.countries);
    assert.deepEqual(final.summaries, expected.summaries);
    assert.equal(final.phase, "FINISHED");
    assert.equal(final.totalRounds, 1);
    assert.equal(final.plannedRounds, 3);
    assert.equal(final.deadline, null);
    assert.throws(() => host(final, "FINISH", now + 2000));
    assert.throws(() => host(final, "START", now + 2000));
  }
});

test("nine rounds give 50 minutes of play and eight recaps, including late and duplicate polls", () => {
  let s = host(classroomPreset(), "START", now);
  let start = now;
  for (let round = 1; round <= 9; round++) {
    assert.equal(s.round, round);
    assert.equal(s.phase, "RUNNING");
    assert.equal(s.deadline, start + (round === 1 ? 360000 : 330000));
    assert.ok(s.countries.every((c) => c.used === 0));
    s.countries[0].used = 2;
    const end = s.deadline!;
    s = settleClock(s, end + 700, () => 1);
    assert.equal(s.summaries.length, round);
    assert.deepEqual(
      settleClock(s, end + 900, () => assert.fail()),
      s,
    );
    if (round === 9) {
      assert.equal(end - now, 3120000);
      assert.equal(s.phase, "FINISHED");
      assert.equal(s.deadline, null);
      assert.deepEqual(
        settleClock(s, end + 600000, () => assert.fail()),
        s,
      );
      break;
    }
    assert.equal(s.phase, "BETWEEN_ROUNDS");
    start = end + 15000;
    assert.equal(s.deadline, start);
    let rolls = 0;
    s = settleClock(s, start + 1200, () => {
      rolls++;
      return 1;
    });
    assert.equal(rolls, s.event === "OIL" ? 2 : 1);
    assert.equal(new Set(s.usedEvents).size, round + 1);
    assert.deepEqual(
      settleClock(s, start + 1400, () => assert.fail()),
      s,
    );
  }
});

test("a teacher can hold the recap, and a long outage never skips play", () => {
  const s = host(classroomPreset(), "START", now);
  const end = s.deadline!;
  const held = host(
    settleClock(s, end, () => 1),
    "PAUSE",
    end + 10000,
  );
  assert.equal(held.remaining, 5);
  assert.equal(held.deadline, null);
  assert.deepEqual(
    settleClock(held, end + 90000, () => assert.fail()),
    held,
  );
  const resumed = host(held, "RESUME", end + 90000);
  assert.equal(resumed.deadline, end + 95000);
  const next = settleClock(resumed, end + 95000, () => 1);
  assert.equal(next.round, 2);
  assert.throws(
    () =>
      execute(
        next,
        { type: "ORDER", action: "BUILD_POL", round: 1 },
        "France",
        false,
        end + 95001,
        () => 1,
      ),
    /Stale|round/i,
  );
  const offline = settleClock(s, end + 800000, () => assert.fail());
  assert.equal(offline.phase, "BETWEEN_ROUNDS");
  assert.equal(offline.deadline, null);
  assert.equal(offline.round, 1);
});

test("final score estimates include the right conditional bonus even after tension falls", () => {
  for (const [tension, war, bonus] of [
    [4, false, 3],
    [5, false, 1],
    [7, false, 1],
    [8, false, 0],
    [10, true, 0],
    [7, true, 0],
  ] as const) {
    const s = world("France", "UK"),
      c = get(s, "France");
    s.tension = tension;
    s.generalWar = war;
    assert.equal(projectedPeace(c, s), 0);
    s.round = s.totalRounds;
    assert.equal(projectedPeace(c, s), bonus);
    const forecast = projectedRoundScore(c, s);
    closeRound(s, now);
    assert.equal(s.summaries[0].scores.France, forecast);
  }
});

test("a country already at its primary target gets a new priority", () => {
  const s = world("France", "UK"),
    c = get(s, "France");
  c.econ = 10;
  assert.notEqual(suggestions(s, c)[0].id, "BUILD_ECON");
  c.econ = 15;
  assert.ok(
    suggestions(s, c).every((m) => !["TRADE", "BUILD_ECON"].includes(m.id)),
  );
});

test("opening guidance avoids unavailable partners and follows occupation and action limits", () => {
  const s = world("France", "UK"),
    c = get(s, "France"),
    partner = get(s, "UK");
  assert.equal(suggestions(s, c).length, 2);
  partner.used = 2;
  assert.ok(suggestions(s, c).every((m) => !m.partner));
  c.master = "UK";
  assert.equal(suggestions(s, c)[0].id, "REBUILD");
  c.used = 2;
  assert.deepEqual(suggestions(s, c), []);
});
