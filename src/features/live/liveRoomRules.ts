import type { LiveReplayItem } from "@/types/live/live";

export function replaySeconds(item: LiveReplayItem) {
  return [item.durationSeconds, item.durationSec].find(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value) && value > 0
  );
}

export function withReplayDurations(
  home: LiveReplayItem[],
  latest: LiveReplayItem[] = []
) {
  const seconds = new Map(
    latest.map((item) => [item.liveId, replaySeconds(item)])
  );
  return home.map((item) => ({
    ...item,
    durationSeconds: replaySeconds(item) ?? seconds.get(item.liveId),
  }));
}

export const CHAT_DRAG_SLOP = 8;

export function shouldToggleChat(
  expanded: boolean,
  distance: number,
  didDrag: boolean
) {
  if (!didDrag && Math.abs(distance) < CHAT_DRAG_SLOP) return true;
  return expanded ? distance >= 40 : distance <= -40;
}

// Keep the home supplement bounded. Replay detail requests increment views.
export async function findReplayDurations(
  ids: number[],
  load: (
    cursor?: number
  ) => Promise<import("@/types/live/live").ReplayListResponse>,
  signal?: AbortSignal
) {
  const remaining = new Set(ids);
  const seen = new Set<number>();
  const matches: LiveReplayItem[] = [];
  let cursor: number | undefined;
  for (let page = 0; page < 3 && remaining.size && !signal?.aborted; page++) {
    const result = await load(cursor).catch((error) => {
      if (page === 0 || signal?.aborted) throw error;
      return null;
    });
    if (!result) break;
    for (const item of result.items) {
      if (replaySeconds(item) && remaining.delete(item.liveId))
        matches.push(item);
    }
    const { hasNext, nextCursor } = result.pageInfo;
    if (!hasNext || nextCursor == null || seen.has(nextCursor)) break;
    seen.add(nextCursor);
    cursor = nextCursor;
  }
  return matches;
}
