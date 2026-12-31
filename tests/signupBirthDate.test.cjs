const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  getSignupBirthDateStatus,
} = require("../src/features/onboarding/signupBirthDate.ts");

const today = new Date(2026, 11, 29);

test("a user becomes eligible on their 14th birthday", () => {
  assert.equal(getSignupBirthDateStatus("121230", "3", today), "underage");
  assert.equal(getSignupBirthDateStatus("121229", "4", today), "eligible");
  assert.equal(getSignupBirthDateStatus("121228", "3", today), "eligible");
  assert.equal(getSignupBirthDateStatus("121230", "1", today), "eligible");
});

test("invalid dates, future dates and incomplete input cannot proceed", () => {
  assert.equal(getSignupBirthDateStatus("110229", "4", today), "invalid");
  assert.equal(getSignupBirthDateStatus("261230", "3", today), "invalid");
  assert.equal(getSignupBirthDateStatus("12123", "4", today), "incomplete");
  assert.equal(getSignupBirthDateStatus("121229", "", today), "incomplete");
});
