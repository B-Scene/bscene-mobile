import type { LiveReservationCoHostCandidate } from "@/types/live/live";

export const MAX_CO_HOSTS = 10;

export function selectCoHosts(previous: number[], additions: number[]) {
  const next = [...new Set([...previous, ...additions])];
  return next.length > MAX_CO_HOSTS ? previous : next;
}

export function coHostUserIds(
  selected: number[],
  candidates: LiveReservationCoHostCandidate[],
  members: { id: number; userId?: number | null }[]
) {
  if (selected.length > MAX_CO_HOSTS) return null;
  const result = new Set<number>();
  for (const id of selected) {
    const candidate = candidates.find((item) => item.bandMemberId === id);
    if (!candidate || candidate.status === "OWNER") return null;
    const userId = candidate.userId ?? members.find((m) => m.id === id)?.userId;
    if (!userId || !Number.isSafeInteger(userId) || userId < 1) return null;
    result.add(userId);
  }
  return [...result];
}
