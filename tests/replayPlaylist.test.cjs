const assert = require('node:assert/strict');
const test = require('node:test');

const {
  parseReplayPlaylist,
  locateReplayPosition,
  toReplayAudioSources,
  isExpectedReplayPlaylistUrl,
} = require('../src/features/live/replayPlaylist.ts');

const now = Date.UTC(2030, 0, 1);
const signed = (key, overrides = {}) => {
  const url = new URL(`https://bscene-recordings.s3.ap-northeast-2.amazonaws.com/${key}.mp4`);
  url.searchParams.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256');
  url.searchParams.set('X-Amz-Credential', 'safe-example');
  url.searchParams.set('X-Amz-Signature', 'safe-example');
  url.searchParams.set('X-Amz-Date', overrides.date ?? '20300101T000000Z');
  url.searchParams.set('X-Amz-Expires', String(overrides.expires ?? 3600));
  return url.toString();
};

const ociSigned = (key) => signed(key).replace(
  'bscene-recordings.s3.ap-northeast-2.amazonaws.com',
  'example-namespace.compat.objectstorage.ap-seoul-1.oraclecloud.com/bscene-recordings',
);

const manifest = (urls, durations = urls.map(() => 5)) => [
  '#EXTM3U',
  '#EXT-X-VERSION:7',
  '#EXT-X-TARGETDURATION:5',
  '#EXT-X-PLAYLIST-TYPE:VOD',
  ...urls.flatMap((url, index) => [
    ...(index ? ['#EXT-X-DISCONTINUITY'] : []),
    `#EXT-X-MAP:URI="${url}"`,
    `#EXTINF:${durations[index]}.0,`,
    url,
  ]),
  '#EXT-X-ENDLIST',
].join('\n');

test('single signed MP4 contains no service headers in native source', () => {
  const parsed = parseReplayPlaylist(manifest([signed('one')]), now);
  assert.equal(parsed.durationSec, 5);
  assert.equal(parsed.segments.length, 1);
  assert.deepEqual(toReplayAudioSources(parsed), [{ uri: signed('one') }]);
  assert.equal('headers' in toReplayAudioSources(parsed)[0], false);
});

test('multiple discontinuous MP4 segments map to a global seek position', () => {
  const parsed = parseReplayPlaylist(manifest([signed('a'), signed('b'), signed('c')], [5, 7, 3]), now);
  assert.equal(parsed.durationSec, 15);
  assert.equal(parsed.segments.length, 3);
  assert.deepEqual(locateReplayPosition(parsed.segments, 9), { index: 1, seconds: 4 });
  assert.deepEqual(locateReplayPosition(parsed.segments, 15), { index: 2, seconds: 3 });
});

test('OCI S3-compatible signed recording URL is supported', () => {
  const parsed = parseReplayPlaylist(manifest([ociSigned('one')]), now);
  assert.equal(parsed.segments.length, 1);
});

test('expired signed URL is rejected so a new manifest can be requested', () => {
  assert.throws(() => parseReplayPlaylist(manifest([signed('old', { expires: 10 })]), now), /만료/);
  assert.doesNotThrow(() => parseReplayPlaylist(manifest([signed('new')]), now));
});

test('external, insecure and credential-bearing segment URLs are rejected', () => {
  for (const url of [
    'https://example.com/audio.mp4',
    signed('x').replace('https:', 'http:'),
    `${signed('x')}&access_token=secret`,
    signed('x').replace('amazonaws.com', 'amazonaws.com.evil.test'),
    ociSigned('x').replace('oraclecloud.com', 'oraclecloud.com.evil.test'),
  ]) {
    assert.throws(() => parseReplayPlaylist(manifest([url]), now));
  }
});

test('malformed manifest and non-independent EXT-X-MAP are rejected', () => {
  assert.throws(() => parseReplayPlaylist('#EXTM3U\n#EXT-X-ENDLIST', now));
  const bad = manifest([signed('a')]).replace(`URI="${signed('a')}"`, `URI="${signed('b')}"`);
  assert.throws(() => parseReplayPlaylist(bad, now), /구조/);
});

test('metadata may point only to the expected authenticated API playlist', () => {
  const base = 'https://dev-api.bscene.app/api';
  assert.equal(isExpectedReplayPlaylistUrl('/lives/7/replay/playlist', 7, base), true);
  assert.equal(isExpectedReplayPlaylistUrl(`${base}/lives/7/replay/playlist`, 7, base), true);
  assert.equal(isExpectedReplayPlaylistUrl('https://evil.test/lives/7/replay/playlist', 7, base), false);
  assert.equal(isExpectedReplayPlaylistUrl('/lives/8/replay/playlist', 7, base), false);
  assert.equal(isExpectedReplayPlaylistUrl('/lives/7/replay/playlist?access_token=x', 7, base), false);
});
