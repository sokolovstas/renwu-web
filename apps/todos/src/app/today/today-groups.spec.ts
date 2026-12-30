import { Issue } from '@renwu/core';
import { todayGroups } from './today-groups';
describe('today tasks', () => {
  const now = new Date('2026-12-29T22:00:00Z');
  it('uses the profile day, calculated dates and zero-date fallback', () => {
    const items: Issue[] = [
      { key: 'past', date_end: '2026-12-29T12:00:00Z' },
      { key: 'starts', date_start: '2026-12-30T11:00:00Z' },
      {
        key: 'overlap',
        date_start: '2026-12-29T16:00:00Z',
        date_end_calc: '2026-12-30T12:00:00Z',
      },
      {
        key: 'open',
        date_start: '2026-12-26T16:00:00Z',
        date_start_calc: '0001-01-01T00:00:00Z',
      },
      {
        key: 'later',
        date_start: '2026-12-28T10:00:00Z',
        date_start_calc: '2026-12-31T07:00:00Z',
      },
      { key: 'undated' },
      {
        key: 'closed',
        date_start: '2026-12-29T17:00:00Z',
        status: { closed: true } as Issue['status'],
      },
    ];
    const result = todayGroups(items, now, 'Europe/Moscow');
    expect(result.map((g) => [g.id, ...g.issues.map((i) => i.key)])).toEqual([
      ['overdue', 'past'],
      ['today', 'starts', 'overlap', 'open'],
    ]);
    expect(todayGroups(items, now, 'UTC')[0].issues.map((i) => i.key)).toEqual([
      'past',
      'overlap',
      'open',
    ]);
  });
});
