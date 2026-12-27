const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  marqueePlan,
  dismissFromHandle,
} = require("../src/shared/components/uiMotionRules.ts");

test("waits for layout and ignores labels that fit including pixel rounding", () => {
  assert.equal(marqueePlan(0, 300), null);
  assert.equal(marqueePlan(240, 121), null);
  assert.equal(marqueePlan(240, 240.5), null);
});

test("scrolls one copy plus the gap at constant speed and stops on resize", () => {
  const { distance, duration } = marqueePlan(120, 320);
  assert.equal(distance, 352);
  assert.equal(duration, 11000);
  assert.equal(marqueePlan(340, 320), null);
});

test("allow slight tap drift and deliberate downward swipes on modal handles", () => {
  assert.equal(dismissFromHandle(-4, 3, false), true);
  assert.equal(dismissFromHandle(9, 45, true), true);
});

test("horizontal, reversed and upward handle gestures keep the sheet open", () => {
  assert.equal(dismissFromHandle(40, 33, true), false);
  assert.equal(dismissFromHandle(1, -55, true), false);
  assert.equal(dismissFromHandle(0, 0, true), false);
});
