import type { TeamBalanceEntry } from '../team-balance.model';
import {
  monday,
  normalizeBalance,
  setPeriod,
  sumFor,
  validBalance,
  weeksIn,
} from './balance';

const row = (id: string, percent: number): TeamBalanceEntry => ({
  container: { id, key: id, title: id },
  periods: [],
  is_worker: true,
  reserve_shared: false,
  default_occupation: percent,
});
const week = '2027-01-04T00:00:00.000Z';

describe('weekly team capacity', () => {
  it('uses Monday midnight UTC across year boundaries', () => {
    expect(
      new Date(monday(Date.parse('2027-01-03T23:59:59Z'))).toISOString(),
    ).toBe('2026-12-28T00:00:00.000Z');
    expect(monday(Date.parse(week))).toBe(Date.parse(week));
  });
  it('distinguishes zero from inheritance and checks other defaults each week', () => {
    const rows = [
      row('a', 60),
      row('b', 40),
      { ...row('c', 99), is_worker: false },
    ];
    setPeriod(rows[0], week, 0);
    expect(sumFor(rows, week)).toBe(40);
    expect(validBalance(rows)).toBe(true);
    setPeriod(rows[0], week, 61);
    expect(validBalance(rows)).toBe(false);
    setPeriod(rows[0], week, null);
    expect(weeksIn(rows)).toEqual([]);
    expect(sumFor(rows, week)).toBe(100);
    rows[0].default_occupation = null;
    expect(validBalance(rows)).toBe(false);
  });
  it('keeps the original response immutable and normalizes equivalent UTC instants', () => {
    const rows = [row('a', 50)];
    setPeriod(rows[0], '2027-01-04T03:00:00+03:00', 30);
    const copy = normalizeBalance(rows);
    expect(weeksIn(copy)).toEqual([week]);
    setPeriod(copy[0], week, 50);
    expect(rows[0].periods[0].occupation).toBe(30);
    expect(() => normalizeBalance([...rows, ...rows])).toThrow();
  });
});
