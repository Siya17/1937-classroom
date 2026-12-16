import { test } from "node:test";
import assert from "node:assert/strict";
import {
  initialState,
  execute,
  redactFor,
  type State,
  type Command,
} from "../src/lib/classroom";
import { cursorOf, slimFor, mergeReply, type Reply } from "../src/lib/sync";
import type { RoomView } from "../src/lib/view";

let seed = 7;
const dice = (n: number) => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return (seed % n) + 1;
};
const names = initialState().countries.map((c) => c.name);

/** What the server would send in full for `viewer` at this point. */
function fullView(
  s: State,
  version: number,
  viewer: string | null,
  gameId = "game-1",
): RoomView {
  return {
    gameId,
    room: "ROOM",
    title: "Test",
    state: redactFor(s, viewer, viewer === null),
    version,
    teacher: viewer === null,
    country: viewer,
    serverNow: 1000 + version,
    teams: [],
  };
}
test("a student already viewing a recap receives the final peace bonus after an early finish", () => {
  const step = (s: State, type: string) =>
    execute(s, { type, round: s.round }, null, true, 1000, () => 1);
  const recap = step(step(initialState(3), "START"), "CLOSE");
  const before = fullView(recap, 3, "UK");
  const final = fullView(step(recap, "FINISH"), 4, "UK");
  assert.ok(final.state.summaries[0].scores.UK > recap.summaries[0].scores.UK);
  const merged = mergeReply(before, slimFor(final, cursorOf(before)));
  assert.deepEqual(merged, { kind: "view", view: final });
});

/** Plays a whole game, calling `after` with the state after every change. */
function play(after: (s: State, version: number) => void) {
  // The same game every time, whatever ran before it.
  seed = 7;
  let s = initialState(3, 420);
  let version = 0;
  let t = 1_000_000;
  const step = (cmd: Command, actor: string | null, teacher = false) => {
    try {
      s = execute(
        s,
        { ...cmd, round: s.round },
        actor,
        teacher,
        (t += 1000),
        dice,
      );
      after(s, ++version);
    } catch {
      /* an illegal move changes nothing, like the real server */
    }
  };
  for (let round = 1; round <= 3; round++) {
    step({ type: "START" }, null, true);
    for (const me of names)
      for (let k = 0; k < 2; k++) {
        const roll = dice(10);
        const other = names[(names.indexOf(me) + dice(13)) % 14];
        if (roll <= 4) step({ type: "ORDER", action: "BUILD_ECON" }, me);
        else if (roll <= 7)
          step(
            {
              type: "PROPOSE",
              action: dice(2) === 1 ? "TRADE" : "ALLIANCE",
              target: other,
            },
            me,
          );
        else if (roll === 8)
          step({ type: "ORDER", action: "SPY", target: other }, me);
        else step({ type: "ORDER", action: "WAR", target: other }, me);
      }
    for (const p of s.proposals.filter((p) => p.status === "PENDING"))
      step(
        { type: dice(3) === 1 ? "DECLINE" : "ACCEPT", proposalId: p.id },
        p.to,
      );
    step({ type: "CLOSE" }, null, true);
  }
}

test("a client that only applies replies always matches a full download", () => {
  for (const viewer of ["Germany", "UK", null]) {
    let held: RoomView | null = null;
    let steps = 0;
    let resyncs = 0;
    play((s, version) => {
      const full = fullView(s, version, viewer);
      // the client polls with the cursor of what it holds
      const reply: Reply = slimFor(full, held ? cursorOf(held) : undefined);
      const merged = mergeReply(held, reply);
      if (merged.kind === "view") held = merged.view;
      else if (merged.kind === "resync") {
        resyncs++;
        held = full;
      }
      assert.deepEqual(held, full, `${viewer} diverged at step ${steps}`);
      steps++;
    });
    assert.ok(steps > 50, "the simulated game should have many steps");
    assert.equal(resyncs, 0, "a well-behaved client never needs to resync");
  }
});

test("a poll with nothing new carries almost nothing", () => {
  const s = initialState();
  const view = fullView(s, 5, "Germany");
  const reply = slimFor(view, cursorOf(view));
  assert.deepEqual(reply, {
    unchanged: true,
    version: 5,
    serverNow: view.serverNow,
  });
  assert.ok(JSON.stringify(reply).length < 80);
  const merged = mergeReply(view, reply);
  assert.deepEqual(merged, { kind: "unchanged", serverNow: view.serverNow });
});

test("a delta carries only the new events and summaries", () => {
  let held: RoomView | null = null;
  let last: { full: RoomView; reply: Reply } | null = null;
  play((s, version) => {
    const full = fullView(s, version, "Germany");
    const reply = slimFor(full, held ? cursorOf(held) : undefined);
    const merged = mergeReply(held, reply);
    held = merged.kind === "view" ? merged.view : held;
    last = { full, reply };
  });
  const { full, reply } = last!;
  assert.ok("delta" in reply && reply.delta);
  const delta = reply as RoomView;
  // The last step closes the final round: tribute, peace result, round and teacher notes.
  assert.ok(delta.state.events.length <= 4, "only the newest events are sent");
  assert.ok(full.state.events.length > 50);
  assert.ok(JSON.stringify(reply).length < JSON.stringify(full).length / 3);
  assert.equal(delta.delta!.events, full.state.events.length);
});

test("private events leave gaps in sequence numbers without breaking merges", () => {
  // Germany proposes to UK: Japan never sees that event, but sees what follows.
  let s = initialState();
  s.countries = s.countries.filter((c) =>
    ["Germany", "Japan", "UK"].includes(c.name),
  );
  s.phase = "RUNNING";
  s.round = 1;
  s.deadline = 9e12;
  const act = (cmd: Command, actor: string) =>
    (s = execute(s, { ...cmd, round: 1 }, actor, false, 1, (n) => n));
  const before = fullView(s, 1, "Japan");
  act({ type: "PROPOSE", action: "TRADE", target: "UK" }, "Germany");
  act({ type: "ACCEPT", proposalId: s.proposals[0].id }, "UK");
  const after = fullView(s, 3, "Japan");
  const sequences = after.state.events.map((e) => e.sequence);
  assert.deepEqual(sequences, [2], "event 1 was private to Germany and UK");
  const merged = mergeReply(before, slimFor(after, cursorOf(before)));
  assert.ok(merged.kind === "view");
  assert.deepEqual(merged.view, after);
});

test("a reply that cannot be applied asks for a full download", () => {
  const s = initialState();
  const view = fullView(s, 4, "Germany");
  // an "unchanged" answer for a version the client does not hold
  assert.deepEqual(
    mergeReply(fullView(s, 3, "Germany"), {
      unchanged: true,
      version: 4,
      serverNow: 1,
    }),
    { kind: "resync" },
  );
  assert.deepEqual(
    mergeReply(null, { unchanged: true, version: 4, serverNow: 1 }),
    { kind: "resync" },
  );
  // a delta with no base, or for another game
  const delta: RoomView = {
    ...view,
    delta: { events: 0, summaries: 0 },
  };
  assert.deepEqual(mergeReply(null, delta), { kind: "resync" });
  assert.deepEqual(mergeReply(fullView(s, 3, "Germany", "other-game"), delta), {
    kind: "resync",
  });
  // a delta whose totals do not add up: duplicated or missing events
  const ran = (() => {
    let state = initialState(1);
    state = execute(state, { type: "START" }, null, true, 1, (n) => n);
    return state;
  })();
  const held = fullView(ran, 1, null);
  const bad: RoomView = {
    ...held,
    version: 2,
    state: { ...held.state, events: held.state.events },
    delta: { events: held.state.events.length, summaries: 0 },
  };
  assert.ok(held.state.events.length > 0);
  assert.deepEqual(
    mergeReply(held, bad),
    { kind: "resync" },
    "duplicated events",
  );
});

test("a cursor for another game, or none, gets the complete view", () => {
  const view = fullView(initialState(), 2, "Germany");
  assert.equal(slimFor(view), view);
  assert.equal(
    slimFor(view, {
      gameId: "someone-else",
      version: 2,
      events: 0,
      summaries: 0,
    }),
    view,
  );
  const merged = mergeReply(null, view);
  assert.deepEqual(merged, { kind: "view", view });
});

test("merging never mutates what the client holds", () => {
  let held: RoomView | null = null;
  let merges = 0;
  play((s, version) => {
    const full = fullView(s, version, "Germany");
    const reply = slimFor(full, held ? cursorOf(held) : undefined);
    const snapshot = held ? structuredClone(held) : null;
    const merged = mergeReply(held, reply);
    // React state must stay immutable: the object we merged from is untouched
    assert.deepEqual(held, snapshot);
    if (merged.kind === "view") {
      if (held) merges++;
      held = merged.view;
    }
  });
  assert.ok(merges > 50);
});
