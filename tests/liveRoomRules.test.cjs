const assert = require('node:assert/strict');
const test = require('node:test');
const { withReplayDurations, shouldToggleChat } = require('../src/features/live/liveRoomRules.ts');

test('home joins by liveId without changing home order, thumbnail or existing duration', () => {
  const home = [
    { liveId: 8, durationSeconds: 0, thumbnailImageUrl: 'home' },
    { liveId: 2, durationSec: 42 },
    { liveId: 3 },
    { liveId: 7 },
  ];
  const latest = [
    { liveId: 2, durationSec: 24 },
    { liveId: 3, durationSeconds: 80 },
    { liveId: 8, durationSec: 3601, thumbnailImageUrl: 'other' },
  ];
  const rows = withReplayDurations(home, latest);
  assert.deepEqual(rows.map(row => row.durationSeconds), [3601, 42, 80, undefined]);
  assert.equal(rows[0].thumbnailImageUrl, 'home');
  assert.equal(home[0].durationSeconds, 0);
});

test('missing or invalid duration never renders a false zero on home', () => {
  const rows = withReplayDurations([{ liveId: 3, durationSeconds: -1, durationSec: 0 }]);
  assert.equal(rows[0].durationSeconds, undefined);
});

test('chat taps allow small finger motion, reversing a drag is not a tap', () => {
  assert.equal(shouldToggleChat(false, 5, false), true);
  assert.equal(shouldToggleChat(true, -4, false), true);
  assert.equal(shouldToggleChat(false, 0, true), false);
  assert.equal(shouldToggleChat(true, 20, true), false);
});

test('chat drags only toggle in the direction of the opposite state', () => {
  for (const expanded of [true, false]) {
    assert.equal(shouldToggleChat(expanded, 60, true), expanded);
    assert.equal(shouldToggleChat(expanded, -60, true), !expanded);
  }
});
