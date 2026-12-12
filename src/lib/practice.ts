import { initialState, execute, type State } from "./classroom";
import { crossBloc } from "./rules";
import { goals } from "./presentation";
export function createPractice(name = "UK") {
  // Two rounds, of which the practice plays only the first: the world-tension
  // bonus is paid when the last round closes, and the practice is about one
  // ordinary round's score.
  const state = initialState(2);
  const other = crossBloc(name, "UK") ? "UK" : "Japan";
  state.countries = state.countries.filter(
    (c) => c.name === name || c.name === other,
  );
  state.phase = "RUNNING";
  state.round = 1;
  state.deadline = 999999999;
  return { state, name, other };
}
export function tryDecision(
  name: string,
  trade: boolean,
  roll = 1 + Math.floor(Math.random() * 10),
) {
  const { state, other } = createPractice(name);
  return trade
    ? practiceAccept(practiceOffer(state, name, other), name)
    : execute(
        state,
        { type: "ORDER", action: "BUILD_ECON", round: 1 },
        name,
        false,
        100001,
        () => roll,
      );
}
export function practiceBuild(state: State, name: string) {
  return execute(
    state,
    {
      type: "ORDER",
      action: goals(state.countries.find((c) => c.name === name)!).practice,
      round: 1,
    },
    name,
    false,
    100001,
    (n) => n,
  );
}
export function practiceOffer(state: State, name: string, other: string) {
  return execute(
    state,
    { type: "PROPOSE", action: "TRADE", target: name, round: 1 },
    other,
    false,
    100002,
    (n) => n,
  );
}
export function practiceAccept(state: State, name: string) {
  return execute(
    state,
    { type: "ACCEPT", proposalId: state.proposals[0].id, round: 1 },
    name,
    false,
    100003,
    (n) => n,
  );
}
export function practiceFinish(state: State) {
  return execute(
    state,
    { type: "CLOSE", round: 1 },
    null,
    true,
    100004,
    (n) => n,
  );
}
/** The events one practice step added, for its result card. */
export function newEvents(before: State, after: State) {
  const last = before.events.at(-1)?.sequence ?? 0;
  return after.events.filter((e) => e.sequence > last);
}
