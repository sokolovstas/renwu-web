import { IssueChangeEvent } from '@renwu/core';

import {
  groupHistoryByDay,
  normalizeTaskHistoryEvent,
  sortHistoryEventsNewestFirst,
} from './history.utils';

describe('history.utils', () => {
  it('groups by local calendar day, leaves events ordered and keeps missing dates separate', () => {
    const event = (id: string, date: string) =>
      ({ id, date }) as IssueChangeEvent;
    const before = event('a', new Date(2026, 11, 29, 23, 59).toISOString());
    const after = event('b', new Date(2026, 11, 30, 0, 1).toISOString());
    const latest = event('c', new Date(2026, 11, 30, 11, 49).toISOString());
    const missing = event('d', 'bad date');
    const days = groupHistoryByDay(
      sortHistoryEventsNewestFirst([after, missing, before, latest]),
    );
    expect(days.map((day) => day.entries.map((item) => item.id))).toEqual([
      ['c', 'b'],
      ['a'],
      ['d'],
    ]);
    expect(days[0].date).toBe(new Date(2026, 11, 30).getTime());
    expect(days[2].date).toBeNull();
  });

  describe('normalizeTaskHistoryEvent', () => {
    it('copies _id to id when id is missing', () => {
      const ev = {
        _id: 'abc123',
        date: '2020-01-02',
      } as unknown as IssueChangeEvent;
      const out = normalizeTaskHistoryEvent(ev);
      expect(out.id).toBe('abc123');
    });

    it('does not overwrite existing id', () => {
      const ev = {
        id: 'keep',
        _id: 'other',
        date: '2020-01-02',
      } as unknown as IssueChangeEvent;
      const out = normalizeTaskHistoryEvent(ev);
      expect(out.id).toBe('keep');
    });

    it('clears source for downstream renderer', () => {
      const ev = {
        id: '1',
        source: 'legacy',
        date: '2020-01-02',
      } as unknown as IssueChangeEvent;
      const out = normalizeTaskHistoryEvent(ev);
      expect(out.source).toBeUndefined();
    });
  });

  describe('sortHistoryEventsNewestFirst', () => {
    it('sorts by date descending', () => {
      const a: IssueChangeEvent = {
        id: 'a',
        date: '2020-01-01T10:00:00.000Z',
      } as IssueChangeEvent;
      const b: IssueChangeEvent = {
        id: 'b',
        date: '2020-01-03T10:00:00.000Z',
      } as IssueChangeEvent;
      const c: IssueChangeEvent = {
        id: 'c',
        date: '2020-01-02T10:00:00.000Z',
      } as IssueChangeEvent;
      const sorted = sortHistoryEventsNewestFirst([a, b, c]);
      expect(sorted.map((e) => e.id)).toEqual(['b', 'c', 'a']);
    });
  });
});
