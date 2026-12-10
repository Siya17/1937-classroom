import { test } from "node:test";
import assert from "node:assert/strict";
import { initialState, execute, type State } from "../src/lib/classroom";
import { warOdds, battleStrength } from "../src/lib/rules";

const now = 100000;
function arena(
  attackerMil: number,
  attackerAllies: number,
  defenderMil: number,
  defenderAllies: number,
): State {
  const s = initialState();
  s.countries = s.countries.filter((c) =>
    ["Germany", "Japan", "UK", "USA"].includes(c.name),
  );
  s.phase = "RUNNING";
  s.round = 1;
  s.deadline = now + 10000;
  const get = (n: string) => s.countries.find((c) => c.name === n)!;
  get("Germany").mil = attackerMil;
  get("Germany").pol = 5;
  get("UK").mil = defenderMil;
  if (attackerAllies) s.alliances.push(["Germany", "Japan"]);
  if (defenderAllies) s.alliances.push(["UK", "USA"]);
  return s;
}
/** Runs one attack with the attacker rolling `a` and the defender rolling `d`. */
function attack(s: State, a: number, d: number) {
  const rolls = [a, d];
  const after = execute(
    s,
    { type: "ORDER", action: "WAR", target: "UK", round: s.round },
    "Germany",
    false,
    now,
    () => rolls.shift()!,
  );
  const vp = (st: State, n: string) =>
    st.countries.find((c) => c.name === n)!.vp;
  // A victory is worth 3 points to the attacker; a defeat gives the defender 2.
  return vp(after, "Germany") - vp(s, "Germany") === 3;
}

test("Germany against Austria at the start wins 30 times in 36", () => {
  const start = initialState();
  const get = (n: string) => start.countries.find((c) => c.name === n)!;
  const odds = warOdds(
    { mil: get("Germany").mil, allies: 0 },
    { mil: get("Austria").mil, allies: 0 },
  );
  assert.equal(odds.wins, 30);
  assert.equal(odds.total, 36);
  assert.ok(Math.abs(odds.chance - 30 / 36) < 1e-12);
});

test("allies add 2 each to a battle, never more than 4 in total", () => {
  assert.equal(battleStrength(5, 0), 5);
  assert.equal(battleStrength(5, 1), 7);
  assert.equal(battleStrength(5, 2), 9);
  assert.equal(battleStrength(5, 3), 9);
});

test("a tie goes to the defender, so equal strength is below even odds", () => {
  // Attacker 6 + die against defender 6 + die: 15 of 36 pairs favour the attacker.
  const odds = warOdds({ mil: 8, allies: 0 }, { mil: 6, allies: 0 });
  assert.equal(odds.wins, 15);
  assert.ok(odds.chance < 0.5);
});

test("the preview matches the engine for every pair of dice", () => {
  for (const attackerMil of [2, 5, 8, 12])
    for (const attackerAllies of [0, 1])
      for (const defenderMil of [0, 3, 6, 9])
        for (const defenderAllies of [0, 1]) {
          const s = arena(
            attackerMil,
            attackerAllies,
            defenderMil,
            defenderAllies,
          );
          const odds = warOdds(
            { mil: attackerMil, allies: attackerAllies },
            { mil: defenderMil, allies: defenderAllies },
          );
          let won = 0;
          for (let a = 1; a <= 6; a++)
            for (let d = 1; d <= 6; d++) {
              const engine = attack(s, a, d);
              assert.equal(
                engine,
                odds.attack + a > odds.defense + d,
                `mil ${attackerMil}/${defenderMil} allies ${attackerAllies}/${defenderAllies} dice ${a},${d}`,
              );
              if (engine) won++;
            }
          assert.equal(won, odds.wins);
        }
});

test("round progress counts teams that have used both orders", async () => {
  const { roundProgress } = await import("../src/lib/progress");
  const s = arena(8, 0, 3, 0);
  s.countries.forEach((c, i) => (c.used = [2, 1, 0, 2][i]));
  const p = roundProgress(s);
  assert.deepEqual([p.open, p.total, p.done, p.allDone], [true, 4, 2, false]);
  assert.deepEqual(p.idle, [s.countries[2].name]);
  assert.equal(p.used(s.countries[1].name), 1);
  s.countries.forEach((c) => (c.used = 2));
  assert.equal(roundProgress(s).allDone, true);
  // Between rounds, or in the lobby, nobody counts as done.
  s.phase = "BETWEEN_ROUNDS";
  assert.deepEqual(
    [roundProgress(s).open, roundProgress(s).total, roundProgress(s).allDone],
    [false, 0, false],
  );
});

test("projection board groups, ranks and averages", async () => {
  const board = await import("../src/lib/board");
  assert.equal(board.blocOf("Germany"), "FASCIST");
  assert.equal(board.blocOf("UK"), "LIBERAL");
  assert.equal(board.blocOf("USSR"), "COMMUNIST");
  assert.equal(board.blocOf("Austria"), "NEUTRAL");
  const countries = [
    { name: "Germany", vp: 5, master: null },
    { name: "UK", vp: 7, master: null },
    { name: "France", vp: 5, master: null },
    { name: "Italy", vp: 1, master: "Germany" },
  ];
  assert.deepEqual(
    board.standings(countries).map((c) => [c.name, c.place]),
    [
      ["UK", 1],
      ["Germany", 2],
      ["France", 2],
      ["Italy", 4],
    ],
  );
  const stub = (vps: Record<string, number>) => ({
    round: 0,
    resources: Object.fromEntries(
      Object.entries(vps).map(([name, vp]) => [name, { name, vp }]),
    ),
  });
  const history = board.blocHistory([
    { ...stub({ Germany: 4, Italy: 2, UK: 3 }), round: 1 },
    { ...stub({ Germany: 8, Italy: 4, UK: 5 }), round: 2 },
  ] as never);
  assert.deepEqual(history.rounds, [1, 2]);
  assert.deepEqual(history.series, [
    { id: "LIBERAL", points: [3, 5] },
    { id: "FASCIST", points: [3, 6] },
  ]);
  assert.deepEqual(board.axisTicks(0), { ticks: [0, 1], top: 1 });
  assert.deepEqual(board.axisTicks(7), { ticks: [0, 2, 4, 6, 8], top: 8 });
  assert.deepEqual(board.axisTicks(23).ticks, [0, 5, 10, 15, 20, 25]);
});

test("headlines leave out private offers", async () => {
  const { publicHeadlines } = await import("../src/lib/board");
  const ev = (
    sequence: number,
    visibleTo?: string[],
    category = "ACTION",
    reason?: string,
  ) => ({ sequence, visibleTo, category, command: { reason } }) as never;
  const shown = publicHeadlines(
    [ev(1), ev(2, ["Germany", "UK"]), ev(3), ev(4), ev(5, ["France"])],
    2,
  );
  assert.deepEqual(
    shown.map((e) => e.sequence),
    [3, 4],
  );
  // A bare "Teacher: START" is noise; an announcement with a reason is news.
  const notes = publicHeadlines(
    [ev(1, undefined, "GM"), ev(2, undefined, "GM", "Allies meet"), ev(3)],
    5,
  );
  assert.deepEqual(
    notes.map((e) => e.sequence),
    [2, 3],
  );
});
