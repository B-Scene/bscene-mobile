import type { LiveReplayItem } from "@/types/live/live";

export function replaySeconds(item: LiveReplayItem) {
  return [item.durationSeconds, item.durationSec].find(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value) && value > 0,
  );
}

export function withReplayDurations(
  home: LiveReplayItem[],
  latest: LiveReplayItem[] = [],
) {
  const seconds = new Map(
    latest.map((item) => [item.liveId, replaySeconds(item)]),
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
  didDrag: boolean,
) {
  if (!didDrag && Math.abs(distance) < CHAT_DRAG_SLOP) return true;
  return expanded ? distance >= 40 : distance <= -40;
}
