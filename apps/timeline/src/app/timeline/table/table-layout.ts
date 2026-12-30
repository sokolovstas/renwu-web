/** Compact layout never writes the user's desktop preference. */
export function timelineTableLayout(
  viewport: number,
  requested: number,
  showTable: boolean,
  compactOpen: boolean,
) {
  const compact = viewport < 700;
  const open = compact ? compactOpen : showTable;
  const available = Math.max(0, viewport - (compact ? 46 : 280));
  const desired = compact ? 360 : Math.min(800, Math.max(200, requested));
  return { compact, width: open ? Math.min(desired, available) : 0 };
}
