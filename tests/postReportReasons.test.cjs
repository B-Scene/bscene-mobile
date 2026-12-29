const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  POST_REPORT_REASONS,
  COMMENT_REPORT_REASONS,
  POST_REPORT_DETAIL_MAX_LENGTH,
} = require("../src/features/post/postReportReasons.ts");

// 서버 ReportType(dev, 운영 배포) 값
const SERVER_REPORT_TYPES = [
  "SPAM",
  "ABUSE",
  "SEXUAL",
  "VIOLENCE",
  "COPYRIGHT",
  "PRIVACY",
  "ETC",
];

test("post report reasons follow the Figma content report screen", () => {
  assert.deepEqual(
    POST_REPORT_REASONS.map(({ type }) => type),
    ["SPAM", "ABUSE", "SEXUAL", "VIOLENCE", "COPYRIGHT", "ETC"],
  );
  assert.ok(POST_REPORT_REASONS.every(({ description }) => description));
  assert.equal(POST_REPORT_DETAIL_MAX_LENGTH, 500);
});

test("comment report reasons follow the Figma comment report sheet", () => {
  assert.deepEqual(
    COMMENT_REPORT_REASONS.map(({ type }) => type),
    ["SPAM", "ABUSE", "SEXUAL", "PRIVACY", "ETC"],
  );
});

test("every reason is a value the server accepts, without duplicates", () => {
  for (const reasons of [POST_REPORT_REASONS, COMMENT_REPORT_REASONS]) {
    const types = reasons.map(({ type }) => type);
    assert.equal(new Set(types).size, types.length);
    assert.ok(types.every((type) => SERVER_REPORT_TYPES.includes(type)));
  }
});
