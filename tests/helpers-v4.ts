import assert from "node:assert/strict";
import {
  initialState,
  execute,
  type State,
  type Command,
} from "../src/lib/classroom";

export const now = 100000;
/** A running first round with only the named countries in play. */
export function world(...names: string[]) {
  const s = initialState(3);
  s.countries = s.countries.filter((c) => names.includes(c.name));
  s.phase = "RUNNING";
  s.round = 1;
  s.deadline = now + 10000;
  return s;
}
export const get = (s: State, name: string) =>
  s.countries.find((c) => c.name === name)!;
/** Dice that return these values in order, and fail on any extra roll. */
export const queue = (...values: number[]) => {
  const rest = [...values];
  return (sides: number) => {
    const v = rest.shift();
    assert.ok(v !== undefined && v <= sides, "unexpected dice request");
    return v;
  };
};
export function act(
  s: State,
  cmd: Command,
  actor: string,
  dice: (sides: number) => number = (n) => n,
) {
  return execute(s, { ...cmd, round: s.round }, actor, false, now, dice);
}
export const teacher = (
  s: State,
  cmd: Command,
  dice: (sides: number) => number = (n) => n,
) => execute(s, { ...cmd, round: s.round }, null, true, now, dice);
/** Runs a command and returns the new state with the events it added. */
export function run(
  s: State,
  cmd: Command,
  actor: string,
  dice: (sides: number) => number = (n) => n,
) {
  const last = s.events.at(-1)?.sequence ?? 0,
    next = act(s, cmd, actor, dice);
  return {
    state: next,
    command: { ...cmd, round: s.round },
    events: next.events.filter((e) => e.sequence > last),
  };
}
