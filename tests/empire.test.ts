import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { get, world, act, teacher } from "./helpers-v4";
import { initialState, redactFor } from "../src/lib/classroom";
import { atlas, citySites, mapRoutes } from "../src/lib/empire";

test("all playable countries have a unique crest and local panorama", () => {
  const names = initialState().countries.map((c) => c.name);
  assert.deepEqual(Object.keys(atlas).sort(), names.sort());
  assert.equal(new Set(names.map((name) => atlas[name][5])).size, names.length);
  for (const name of names)
    assert.ok(existsSync("public/cities/" + name + ".webp"));
});
test("an offer holds privately and an agreement builds for both teams without changing scores", () => {
  let s = world("UK", "Japan", "Italy");
  s = act(s, { type: "PROPOSE", action: "TRADE", target: "Japan" }, "UK");
  const id = s.proposals[0].id;
  for (const viewer of ["UK", "Japan"])
    assert.equal(mapRoutes(s, viewer)[0]?.sequence, 0);
  assert.deepEqual(mapRoutes(s), []);
  assert.deepEqual(mapRoutes(s, "Italy"), []);
  assert.equal(citySites(s, get(s, "UK")).size, 0);
  for (const type of ["CANCEL", "DECLINE"]) {
    const ended = act(
      s,
      { type, proposalId: id },
      type === "CANCEL" ? "UK" : "Japan",
    );
    assert.deepEqual(mapRoutes(ended, "UK"), []);
    assert.equal(citySites(ended, get(ended, "UK")).size, 0);
  }
  s = act(s, { type: "ACCEPT", proposalId: id }, "Japan");
  const before = structuredClone(s);
  assert.equal(mapRoutes(redactFor(s, null, false)).length, 1);
  for (const name of ["UK", "Japan"])
    assert.ok(citySites(s, get(s, name)).has("trade"));
  const earned = citySites(s, get(s, "UK"));
  assert.ok(earned.has("industry"));
  assert.deepEqual(s, before);
  s = teacher(s, {
    type: "ADJUST",
    resource: "econ",
    target: "UK",
    delta: -4,
    reason: "activity test",
  });
  assert.deepEqual(citySites(redactFor(s, "UK", false), get(s, "UK")), earned);
  s.round++;
  assert.equal(mapRoutes(s).length, 0);
  assert.deepEqual(citySites(s, get(s, "UK")), earned);
});
test("development sites require an actual increase and keep their first unlock", () => {
  for (const key of ["econ", "mil", "pol", "dip"] as const) {
    let s = world("UK", "Japan");
    const order = { type: "ORDER", action: "BUILD_" + key.toUpperCase() };
    const capped = structuredClone(s);
    get(capped, "UK")[key] = 15;
    const held = act(capped, { ...order, confirmNoGain: true }, "UK");
    assert.ok(!citySites(held, get(held, "UK")).has(key));
    s = act(s, order, "UK");
    const seq = citySites(s, get(s, "UK")).get(key);
    assert.equal(seq, s.events.at(-1)?.sequence);
    s = act(s, order, "UK");
    assert.equal(citySites(s, get(s, "UK")).get(key), seq);
  }
});
