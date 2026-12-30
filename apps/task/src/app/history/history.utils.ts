import { IssueChangeEvent } from '@renwu/core';

/** Aligns legacy payload variants with what `IssueHistoryItemComponent` expects. */
export function normalizeTaskHistoryEvent(
  ev: IssueChangeEvent,
): IssueChangeEvent {
  const e = { ...ev } as Record<string, unknown>;
  if (e['id'] == null && e['_id'] != null) {
    e['id'] = String(e['_id']);
  }
  e['source'] = undefined;
  return e as unknown as IssueChangeEvent;
}

export function sortHistoryEventsNewestFirst(
  events: IssueChangeEvent[],
): IssueChangeEvent[] {
  return [...events]
    .map(normalizeTaskHistoryEvent)
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
}

/** Group in the same local time zone used by rwDate, including around midnight. */
export function groupHistoryByDay(events: IssueChangeEvent[]) {
  const days = new Map<number | null, IssueChangeEvent[]>();
  for (const event of events) {
    const time = Date.parse(event.date);
    const day = time >= 0 ? new Date(time).setHours(0, 0, 0, 0) : null;
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(event);
  }
  return Array.from(days, ([date, entries]) => ({ date, entries }));
}
