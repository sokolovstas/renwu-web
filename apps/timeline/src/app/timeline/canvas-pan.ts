/**
 * Clamp camera X to the current date track.
 * Pass mobile row and viewport heights to bound Y. Desktop pans freely.
 */
export function clampTimelinePan(
  x: number,
  y: number,
  trackWidth: number,
  viewportWidth: number,
  contentHeight?: number,
  viewportHeight?: number,
): { x: number; y: number } {
  const maxX = Math.max(0, trackWidth - viewportWidth);
  if (contentHeight != null && viewportHeight != null) {
    y = Math.max(0, Math.min(y, contentHeight - viewportHeight));
  }
  return {
    x: Math.min(maxX, Math.max(0, Math.floor(x))),
    y: Math.floor(y),
  };
}
