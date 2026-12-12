import { test } from "node:test";
import assert from "node:assert/strict";
import { bubbleTop } from "../src/components/classroom/ScreenTour";

// A 1280×720 laptop window; the bilingual bubble is about 340px high.
const screen = 720,
  bubble = 340;
const onScreen = (top: number, height = bubble) =>
  top >= 0 && top + height <= screen;

test("the tour bubble sits below the highlighted part when it fits", () => {
  assert.equal(bubbleTop({ top: 100, bottom: 300 }, bubble, screen), 314);
});

test("it goes above the part when there is no room below", () => {
  const top = bubbleTop({ top: 500, bottom: 650 }, bubble, screen);
  assert.equal(top, 500 - 14 - bubble);
  assert.ok(onScreen(top));
});

test("a part taller than the screen keeps the bubble on screen", () => {
  // Measured on the decision cards: they ran from -31 to 752, and the bubble
  // used to be drawn above them, entirely off screen.
  const top = bubbleTop({ top: -31, bottom: 752 }, bubble, screen);
  assert.ok(onScreen(top));
  assert.equal(top, screen - 12 - bubble);
});

test("the bubble stays on screen when the part is scrolled away", () => {
  assert.ok(onScreen(bubbleTop({ top: -600, bottom: -400 }, bubble, screen)));
  assert.ok(onScreen(bubbleTop({ top: 900, bottom: 1100 }, bubble, screen)));
});

test("a bubble taller than the screen starts at its top", () => {
  assert.equal(bubbleTop({ top: 100, bottom: 200 }, 900, screen), 12);
});
