// Ignore sub-pixel rounding at the clipping edge.
export function marqueePlan(width: number, content: number) {
  if (width <= 0 || content <= width + 1) return null;
  const distance = content + 32;
  return { distance, duration: Math.round((distance * 1000) / 32) };
}

export function dismissFromHandle(dx: number, dy: number, moved: boolean) {
  return (!moved && Math.hypot(dx, dy) < 8) || (dy >= 32 && dy > Math.abs(dx));
}
