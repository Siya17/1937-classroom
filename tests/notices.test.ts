import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, redactFor, type State } from "../src/lib/classroom";
import {
  getNotices,
  getTeacherNotices,
  projectorNotices,
  tensionNotices,
  timeWarnings,
} from "../src/lib/notifications";
import { arrange } from "../src/components/classroom/AlertCenter";
import { EVENT_DECK } from "../src/lib/gameEngine";
import { RISING_MAX, peaceBonus } from "../src/lib/rules";
import { world, act, teacher, queue, get } from "./helpers-v4";

const seen = (s: State, who: string) =>
  getNotices(redactFor(s, who, false), who, "en");
const peaceful = () => EVENT_DECK.findIndex((e) => e.code === "PEACE") + 1;

test("a new round opens with a centre card about the world event", () => {
  let s = initialState(3);
  s.countries = s.countries.filter((c) => ["UK", "France"].includes(c.name));
  s = teacher(s, { type: "START" }, peaceful);
  const news = seen(s, "UK").find((n) => n.id === "news:1")!;
  assert.equal(news.kind, "news");
  assert.equal(news.spotlight, true);
  assert.match(news.title, /World news · Round 1 of 3/);
});

test("the defender's card says who won, either way", () => {
  const lost = act(
    world("Germany", "Austria"),
    { type: "ORDER", action: "WAR", target: "Austria" },
    "Germany",
    queue(6, 1),
  );
  const a = seen(lost, "Austria").find(
    (n) => n.title === "Your country was attacked",
  )!;
  assert.equal(a.spotlight, true);
  assert.equal(a.tone, "bad");
  assert.match(a.headline!, /^Germany won/);

  const held = act(
    world("Germany", "UK"),
    { type: "ORDER", action: "WAR", target: "UK" },
    "Germany",
    queue(1, 6),
  );
  const b = seen(held, "UK").find(
    (n) => n.title === "Your country was attacked",
  )!;
  assert.equal(b.tone, "good");
  assert.match(b.headline!, /^You held off Germany/);
  // The attacker gets no card about its own battle from the event stream.
  assert.ok(
    !seen(held, "Germany").some((n) => n.title === "Your country was attacked"),
  );
});

test("an ally leaving is announced to the country left behind", () => {
  let s = world("Germany", "Italy");
  s = act(
    s,
    { type: "PROPOSE", action: "ALLIANCE", target: "Italy" },
    "Germany",
  );
  s = act(s, { type: "ACCEPT", proposalId: s.proposals[0].id }, "Italy");
  s = act(s, { type: "ORDER", action: "BREAK", target: "Germany" }, "Italy");
  const card = seen(s, "Germany").find((n) => n.title === "Alliance ended")!;
  assert.equal(card.message, "Italy left its alliance with your country.");
});

test("a teammate's decision shows on the team's other devices", () => {
  const s = act(
    world("UK", "France"),
    { type: "ORDER", action: "BUILD_ECON" },
    "UK",
    queue(7),
  );
  const card = seen(s, "UK").find((n) => n.id.startsWith("team:"))!;
  assert.equal(card.kind, "team");
  assert.equal(card.spotlight, false);
  assert.ok(!seen(s, "France").some((n) => n.id.startsWith("team:")));
});

test("world tension changing zone produces a card", () => {
  const cards = tensionNotices(
    [
      {
        sequence: 7,
        round: 1,
        at: 0,
        category: "WAR",
        message: { en: "", ja: "" },
        draws: [],
        tension: { before: 3, after: 5 },
      } as never,
    ],
    "en",
  );
  assert.equal(cards.length, 1);
  assert.match(cards[0].message, /World tension is now/);
  assert.deepEqual(tensionNotices([], "en"), []);
});

test("the teacher is told when every team has finished", () => {
  let s = world("UK", "France");
  for (const who of ["UK", "France"])
    for (let i = 0; i < 2; i++)
      s = act(s, { type: "ORDER", action: "BUILD_ECON" }, who, queue(7));
  const done = getTeacherNotices(s, "en").find((n) => n.id === "alldone:1")!;
  assert.equal(done.action, "close-round");
});

test("time warnings appear once each, at one minute and 15 seconds", () => {
  const s = { phase: "RUNNING", round: 2 } as const;
  assert.deepEqual(timeWarnings(s, 90, "en"), []);
  assert.equal(timeWarnings(s, 60, "en").length, 1);
  assert.equal(timeWarnings(s, 10, "en").length, 1);
  assert.notEqual(
    timeWarnings(s, 60, "en")[0].id,
    timeWarnings(s, 10, "en")[0].id,
  );
  assert.deepEqual(timeWarnings({ phase: "PAUSED", round: 2 }, 10, "en"), []);
});

test("the projector only shows what happened after it opened", () => {
  const s = world("Germany", "Austria"),
    since = s.events.at(-1)?.sequence ?? 0,
    after = act(
      s,
      { type: "ORDER", action: "WAR", target: "Austria" },
      "Germany",
      queue(6, 1),
    );
  const cards = projectorNotices(redactFor(after, null, false), since, "en");
  assert.ok(
    cards.some((n) => n.title === "Battle" && /Germany/.test(n.headline ?? "")),
  );
  assert.ok(cards.every((n) => n.spotlight));
  const later = after.events.at(-1)!.sequence;
  assert.deepEqual(
    projectorNotices(redactFor(after, null, false), later, "en"),
    [],
  );
});

test("centre cards queue results first and demote the oldest past three", () => {
  const card = (
    id: string,
    kind: "result" | "news" | "event",
    sequence: number,
  ) => ({
    id,
    kind,
    tone: "info" as const,
    icon: "",
    spotlight: true,
    title: id,
    message: "",
    sequence,
  });
  const { spotlights, toasts } = arrange([
    card("a", "event", 1),
    card("b", "event", 2),
    card("c", "news", 3),
    card("d", "event", 4),
    card("r", "result", 5),
  ]);
  // Own result, then the news, then the newest other card; the rest wait in
  // the corner.
  assert.deepEqual(
    spotlights.map((n) => n.id),
    ["r", "c", "d"],
  );
  assert.deepEqual(
    toasts.map((n) => n.id),
    ["a", "b"],
  );
});

/** Closes the last round at this tension and returns each team's card. */
function endGame(
  tension: number,
  names: string[],
  prepare?: (s: State) => void,
) {
  let s = world(...names);
  s.totalRounds = 1;
  s.tension = tension;
  s.generalWar = tension >= 10;
  prepare?.(s);
  s = teacher(s, { type: "CLOSE" });
  return (who: string, lang: "en" | "ja" = "en") =>
    getNotices(redactFor(s, who, false), who, lang).find(
      (n) => n.kind === "round",
    )!;
}

test("the game-over card says whether peace held", () => {
  const calm = endGame(2, ["UK", "France"]);
  assert.equal(calm("UK").title, "Game over");
  assert.ok(
    calm("UK").lines!.includes(
      `Includes the +${peaceBonus(2, false)} peace bonus: world tension ended at 2.`,
    ),
  );
  assert.ok(
    calm("UK", "ja").lines!.includes(
      `平和ボーナス+${peaceBonus(2, false)}を含みます（世界の緊張度は2で終了）。`,
    ),
  );
  const rising = endGame(6, ["UK", "France"]);
  assert.ok(
    rising("France").lines!.includes(
      `Includes the +${peaceBonus(6, false)} peace bonus: world tension ended at 6.`,
    ),
  );
  const tense = endGame(RISING_MAX + 1, ["UK", "France"]);
  assert.ok(
    tense("UK").lines!.includes(
      `No peace bonus: world tension ended at ${RISING_MAX + 1}, above ${RISING_MAX}.`,
    ),
  );
  const war = endGame(10, ["UK", "France"]);
  assert.ok(
    war("UK").lines!.includes("No peace bonus: general war broke out."),
  );
});

test("an occupied country's game-over card says the peace bonus passed it by", () => {
  const card = endGame(2, ["Germany", "Austria", "UK"], (s) => {
    get(s, "Austria").master = "Germany";
  });
  const bonus = peaceBonus(2, false);
  assert.ok(
    card("Austria").lines!.includes(
      `Independent countries earned a +${bonus} peace bonus at world tension 2. Occupied countries earn none.`,
    ),
  );
  assert.ok(
    card("Germany").lines!.includes(
      `Includes the +${bonus} peace bonus: world tension ended at 2.`,
    ),
  );
});

test("cards for earlier rounds say nothing about the peace bonus", () => {
  const s = teacher(world("UK", "France"), { type: "CLOSE" });
  const card = seen(s, "UK").find((n) => n.kind === "round")!;
  assert.equal(card.title, "Round 1 closed");
  assert.ok(!card.lines!.some((line) => /peace/i.test(line)));
});
