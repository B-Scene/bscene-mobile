/**
 * The replay API emits a VOD HLS manifest whose EXT-X-MAP and media URI are the
 * same independently playable MP4 object. Extract those objects for Expo Audio's
 * native playlist so the player never receives a B:Scene authorization header.
 */
export type ReplaySegment = { uri: string; durationSec: number };
export type ReplayPlaylist = {
  segments: ReplaySegment[];
  durationSec: number;
  expiresAt: number;
};

/** The metadata may name only the authenticated B:Scene API endpoint. */
export function isExpectedReplayPlaylistUrl(
  playbackUrl: string,
  liveId: number,
  apiBaseUrl: string,
) {
  const path = `/lives/${liveId}/replay/playlist`;
  return (
    playbackUrl === path ||
    playbackUrl === `${apiBaseUrl.replace(/\/$/, "")}${path}`
  );
}

const MAX_MANIFEST_LENGTH = 512_000;
const MAX_SEGMENTS = 1_000;
const S3_HOST = /(?:^|\.)s3(?:[.-][a-z0-9.-]+)?\.amazonaws\.com(?:\.cn)?$/i;
const OCI_S3_HOST =
  /^[a-z0-9-]+\.compat\.objectstorage\.[a-z0-9-]+\.(?:oraclecloud\.com|oci\.customer-oci\.com)$/i;

const parseSignedSegmentUrl = (raw: string, now: number) => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("다시보기 음원 주소가 올바르지 않아요.");
  }

  if (
    url.protocol !== "https:" ||
    !(S3_HOST.test(url.hostname) || OCI_S3_HOST.test(url.hostname)) ||
    url.username ||
    url.password ||
    url.hash ||
    !url.pathname.toLowerCase().endsWith(".mp4") ||
    [...url.searchParams.keys()].some((key) =>
      /^(?:access_token|authorization|cookie)$/i.test(key),
    )
  ) {
    throw new Error("신뢰할 수 없는 다시보기 음원 주소예요.");
  }

  const params = url.searchParams;
  const issued = params.get("X-Amz-Date") ?? "";
  const expires = Number(params.get("X-Amz-Expires"));
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(issued);
  const issuedAt = match
    ? Date.UTC(
        +match[1],
        +match[2] - 1,
        +match[3],
        +match[4],
        +match[5],
        +match[6],
      )
    : NaN;
  const expiresAt = issuedAt + expires * 1_000;

  if (
    params.get("X-Amz-Algorithm") !== "AWS4-HMAC-SHA256" ||
    !params.get("X-Amz-Credential") ||
    !params.get("X-Amz-Signature") ||
    !Number.isFinite(issuedAt) ||
    !Number.isInteger(expires) ||
    expires <= 0 ||
    !Number.isFinite(expiresAt)
  ) {
    throw new Error("다시보기 음원 서명을 확인할 수 없어요.");
  }

  if (expiresAt <= now + 30_000) {
    throw new Error("다시보기 음원 주소가 만료됐어요. 다시 불러와 주세요.");
  }

  return { uri: url.toString(), expiresAt };
};

export function parseReplayPlaylist(
  manifest: string,
  now = Date.now(),
): ReplayPlaylist {
  if (!manifest || manifest.length > MAX_MANIFEST_LENGTH) {
    throw new Error("다시보기 재생 목록 크기가 올바르지 않아요.");
  }

  const lines = manifest
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines[0] !== "#EXTM3U" || lines.at(-1) !== "#EXT-X-ENDLIST") {
    throw new Error("다시보기 재생 목록 형식이 올바르지 않아요.");
  }

  const segments: ReplaySegment[] = [];
  let mapUri = "";
  let duration: number | null = null;
  let expiresAt = Infinity;
  let hasVodType = false;

  for (const line of lines.slice(1, -1)) {
    if (line === "#EXT-X-PLAYLIST-TYPE:VOD") {
      hasVodType = true;
    } else if (line.startsWith("#EXT-X-MAP:")) {
      const match = /^#EXT-X-MAP:URI="([^"]+)"$/.exec(line);
      if (!match || duration !== null)
        throw new Error("다시보기 초기화 정보가 올바르지 않아요.");
      mapUri = match[1];
    } else if (line.startsWith("#EXTINF:")) {
      const match = /^#EXTINF:(\d+(?:\.\d+)?),$/.exec(line);
      duration = match ? Number(match[1]) : NaN;
      if (!mapUri || !Number.isFinite(duration) || duration <= 0) {
        throw new Error("다시보기 구간 정보가 올바르지 않아요.");
      }
    } else if (line.startsWith("#")) {
      if (
        line !== "#EXT-X-DISCONTINUITY" &&
        !/^#EXT-X-(?:VERSION|TARGETDURATION):\d+$/.test(line)
      ) {
        throw new Error("지원하지 않는 다시보기 재생 목록이에요.");
      }
    } else {
      if (duration === null || !mapUri || line !== mapUri) {
        throw new Error("지원하지 않는 다시보기 음원 구조예요.");
      }
      const signed = parseSignedSegmentUrl(line, now);
      segments.push({ uri: signed.uri, durationSec: duration });
      expiresAt = Math.min(expiresAt, signed.expiresAt);
      if (segments.length > MAX_SEGMENTS) {
        throw new Error("다시보기 구간이 너무 많아요.");
      }
      mapUri = "";
      duration = null;
    }
  }

  if (!hasVodType || !segments.length || mapUri || duration !== null) {
    throw new Error("다시보기 재생 목록이 완전하지 않아요.");
  }

  return {
    segments,
    durationSec: segments.reduce(
      (sum, segment) => sum + segment.durationSec,
      0,
    ),
    expiresAt,
  };
}

export function locateReplayPosition(
  segments: ReplaySegment[],
  seconds: number,
) {
  const total = segments.reduce((sum, segment) => sum + segment.durationSec, 0);
  let remaining = Math.max(0, Math.min(total, seconds));
  for (let index = 0; index < segments.length; index++) {
    const duration = segments[index].durationSec;
    if (remaining < duration || index === segments.length - 1) {
      return { index, seconds: Math.min(remaining, duration) };
    }
    remaining -= duration;
  }
  return { index: 0, seconds: 0 };
}

/** The native player receives only signed MP4 URLs, never service credentials. */
export function toReplayAudioSources(playlist: ReplayPlaylist | null) {
  return playlist?.segments.map((segment) => ({ uri: segment.uri })) ?? [];
}
