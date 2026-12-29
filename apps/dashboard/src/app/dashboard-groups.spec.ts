import { Issue } from '@renwu/core';
import {
  classifyIssueSchedule,
  groupIssues,
  weekOverview,
} from './dashboard-groups';

function issue(partial: Partial<Issue> & Pick<Issue, 'id' | 'title'>): Issue {
  return partial as Issue;
}

describe('classifyIssueSchedule', () => {
  // Thursday 20 Aug 2026 12:00 local
  const now = new Date(2026, 7, 20, 12, 0, 0);

  it('marks undated when calc dates are Go zero', () => {
    expect(
      classifyIssueSchedule(
        issue({
          id: '1',
          title: 'none',
          date_start_calc: '0001-01-01T00:00:00Z',
          date_end_calc: '0001-01-01T00:00:00Z',
        }),
        now,
      ),
    ).toEqual({ kind: 'undated' });
  });

  it('puts overlapping today in today', () => {
    expect(
      classifyIssueSchedule(
        issue({
          id: '1',
          title: 'today',
          date_start_calc: new Date(2026, 7, 20, 9, 0, 0).toISOString(),
          date_end_calc: new Date(2026, 7, 20, 18, 0, 0).toISOString(),
        }),
        now,
      ).kind,
    ).toBe('today');
  });

  it('puts already-started open work in today', () => {
    expect(
      classifyIssueSchedule(
        issue({
          id: '1',
          title: 'started',
          date_start_calc: new Date(2026, 7, 18, 9, 0, 0).toISOString(),
        }),
        now,
      ).kind,
    ).toBe('today');
  });

  it('puts ended-before-today in overdue', () => {
    expect(
      classifyIssueSchedule(
        issue({
          id: '1',
          title: 'late',
          date_start_calc: new Date(2026, 7, 18, 9, 0, 0).toISOString(),
          date_end_calc: new Date(2026, 7, 19, 18, 0, 0).toISOString(),
        }),
        now,
      ).kind,
    ).toBe('overdue');
  });

  it('puts later this week in week', () => {
    expect(
      classifyIssueSchedule(
        issue({
          id: '1',
          title: 'friday',
          date_start_calc: new Date(2026, 7, 21, 9, 0, 0).toISOString(),
          date_end_calc: new Date(2026, 7, 21, 18, 0, 0).toISOString(),
        }),
        now,
      ).kind,
    ).toBe('week');
  });

  it('puts next week in later with that day', () => {
    const nextMon = new Date(2026, 7, 24, 9, 0, 0);
    const classified = classifyIssueSchedule(
      issue({
        id: '1',
        title: 'next',
        date_start_calc: nextMon.toISOString(),
        date_end_calc: new Date(2026, 7, 24, 18, 0, 0).toISOString(),
      }),
      now,
    );
    expect(classified.kind).toBe('later');
    if (classified.kind === 'later') {
      expect(classified.date.getFullYear()).toBe(2026);
      expect(classified.date.getMonth()).toBe(7);
      expect(classified.date.getDate()).toBe(24);
    }
  });
});

describe('groupIssues', () => {
  const now = new Date(2026, 7, 20, 12, 0, 0);

  it('preserves source order for recent issues and sorted searches without grouping', () => {
    const groups = groupIssues(
      [issue({ id: 'b', title: 'B' }), issue({ id: 'a', title: 'A' })],
      'none',
      now,
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe('all');
    expect(groups[0].issues.map((i) => i.title)).toEqual(['B', 'A']);
  });

  it('orders schedule buckets overdue / today / week / later days / undated', () => {
    const groups = groupIssues(
      [
        issue({
          id: 'u',
          title: 'No date',
        }),
        issue({
          id: 'l',
          title: 'Next week',
          date_start_calc: new Date(2026, 7, 25, 9, 0, 0).toISOString(),
          date_end_calc: new Date(2026, 7, 25, 18, 0, 0).toISOString(),
        }),
        issue({
          id: 't',
          title: 'Today',
          date_start_calc: new Date(2026, 7, 20, 9, 0, 0).toISOString(),
          date_end_calc: new Date(2026, 7, 20, 18, 0, 0).toISOString(),
        }),
        issue({
          id: 'w',
          title: 'Friday',
          date_start_calc: new Date(2026, 7, 21, 9, 0, 0).toISOString(),
          date_end_calc: new Date(2026, 7, 21, 18, 0, 0).toISOString(),
        }),
        issue({
          id: 'o',
          title: 'Overdue',
          date_start_calc: new Date(2026, 7, 18, 9, 0, 0).toISOString(),
          date_end_calc: new Date(2026, 7, 19, 18, 0, 0).toISOString(),
        }),
      ],
      'schedule',
      now,
    );
    expect(groups.map((g) => g.kind)).toEqual([
      'overdue',
      'today',
      'week',
      'day',
      'undated',
    ]);
    expect(groups[3].date?.getDate()).toBe(25);
  });

  it('groups by calendar day', () => {
    const groups = groupIssues(
      [
        issue({
          id: '2',
          title: 'Fri',
          date_start_calc: new Date(2026, 7, 21, 9, 0, 0).toISOString(),
        }),
        issue({
          id: '1',
          title: 'Thu',
          date_start_calc: new Date(2026, 7, 20, 9, 0, 0).toISOString(),
        }),
      ],
      'day',
      now,
    );
    expect(groups.map((g) => g.kind)).toEqual(['day', 'day']);
    expect(groups[0].date?.getDate()).toBe(20);
    expect(groups[1].date?.getDate()).toBe(21);
  });
});

describe('dashboard breakdowns', () => {
  it('uses calculated assignees, falls back to explicit users and groups unassigned issues', () => {
    const user = { id: '1', full_name: 'Ann' };
    const other = { id: '2', full_name: 'Sam' };
    const groups = groupIssues(
      [
        { id: 'a', assignes_calc: [user, other, user], assignes: [other] },
        { id: 'b', assignes_calc: [], assignes: [user] },
        { id: 'c' },
      ],
      'assignee',
    );
    expect(groups.map((g) => [g.label, g.issues.map((i) => i.id)])).toEqual([
      ['Ann', ['a', 'b']],
      ['Sam', ['a']],
      ['', ['c']],
    ]);
  });
  it('keeps different status IDs and missing status separate', () => {
    const list = ['a', 'b', 'a'].map(
      (id) => ({ status: { id, label: 'Open', color: '#abc' } }) as Issue,
    );
    const groups = groupIssues([...list, {}], 'status');
    expect(groups.map((g) => g.issues.length)).toEqual([2, 1, 1]);
    expect(groups[0].color).toBe('#abc');
  });
});

describe('Weekly agenda', () => {
  const now = new Date(2026, 7, 20, 12);
  const at = (day: number) => new Date(2026, 7, day, 12).toISOString();
  it('uses the closest period once, prefers calculated dates and counts all open work', () => {
    const { groups, metrics } = weekOverview(
      [
        { id: 'late', date_end: at(19) },
        { id: 'span', date_start: at(19), date_end: at(23) },
        { id: 'active', date_start: at(18), status: { in_progress: true } },
        { id: 'next', date_start: at(20), date_start_calc: at(21) },
        { id: 'sun', date_end: at(23), date_end_calc: '0001-01-01T00:00:00Z' },
        { id: 'sat', date_start: at(22) },
        { id: 'later', date_start: at(24) },
        { id: 'no-date', status: { label: 'Closed' } },
        { id: 'closed', date_end: at(20), status: { closed: true } },
        { id: 'done', date_end: at(20), status: { completed: true } },
      ] as Issue[],
      now,
    );
    expect(groups.map((g) => [g.kind, g.issues.map((i) => i.id)])).toEqual([
      ['today', ['active', 'span']],
      ['tomorrow', ['next']],
      ['rest', ['sat', 'sun']],
    ]);
    expect(metrics.open).toHaveLength(8);
    expect(metrics.active.map((i) => i.id)).toEqual(['active']);
    expect(metrics.overdue.map((i) => i.id)).toEqual(['late']);
    expect(metrics.undated.map((i) => i.id)).toEqual(['no-date']);
  });
  it('keeps Monday visible on Sunday even across years, without including Tuesday', () => {
    const groups = groupIssues(
      [
        { id: 'mon', date_end: new Date(2024, 0, 1, 0).toISOString() },
        { id: 'tue', date_start: new Date(2024, 0, 2, 0).toISOString() },
      ],
      'agenda',
      new Date(2023, 11, 31, 23, 59),
    );
    expect(groups.map((g) => g.issues.map((i) => i.id))).toEqual([
      [],
      ['mon'],
      [],
    ]);
    expect(groupIssues([], 'agenda', now)).toHaveLength(3);
  });
  it('keeps the full source order available for a brief list', () => {
    const list = Array.from({ length: 7 }, (_, i) => ({ id: String(7 - i) }));
    expect(groupIssues(list, 'brief', now)[0].issues).toEqual(list);
  });
});
