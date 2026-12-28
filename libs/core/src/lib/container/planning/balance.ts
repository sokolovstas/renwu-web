import type { TeamBalance, TeamBalanceEntry } from '../team-balance.model';

// Workbot truncates timestamps to multiples of 7 days from 0001-01-01 UTC.
export const WEEK_MS = 7 * 86400000;
export function monday(time: number): number {
  return Math.floor((time + 3 * 86400000) / WEEK_MS) * WEEK_MS - 3 * 86400000;
}

export function isoDay(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

export function normalizeBalance(rows: TeamBalance): TeamBalance {
  const ids = new Set<string>();
  return rows
    .map((row) => {
      if (!row.container?.id || ids.has(row.container.id))
        throw new Error('Invalid membership');
      ids.add(row.container.id);
      const periods = (row.periods ?? [])
        .map((period) => ({
          // Go omits the UI-only default flag and serializes fields in struct
          // order. Normalize both snapshots before the stale-write check.
          period_start: new Date(period.period_start).toISOString(),
          occupation: period.occupation,
          title: period.title ?? '',
          default: false,
        }))
        .sort((a, b) => a.period_start.localeCompare(b.period_start));
      return { ...row, periods };
    })
    .sort((a, b) => a.container.id.localeCompare(b.container.id));
}

export function periodFor(row: TeamBalanceEntry, week: string) {
  return row.periods.find((p) => p.period_start === week);
}

export function setPeriod(
  row: TeamBalanceEntry,
  week: string,
  value: number | null,
) {
  const period = periodFor(row, week);
  if (value === null) row.periods = row.periods.filter((p) => p !== period);
  else if (period) period.occupation = value;
  else
    row.periods.push({
      period_start: week,
      occupation: value,
      default: false,
      title: '',
    });
}

export function allocation(row: TeamBalanceEntry, week?: string) {
  return (
    (week ? periodFor(row, week)?.occupation : undefined) ??
    row.default_occupation
  );
}

export function sumFor(rows: TeamBalance, week?: string) {
  return (
    Math.round(
      rows.reduce(
        (total, row) => total + (row.is_worker ? allocation(row, week) : 0),
        0,
      ) * 1e8,
    ) / 1e8
  );
}

export function weeksIn(rows: TeamBalance): string[] {
  return [
    ...new Set(rows.flatMap((row) => row.periods.map((p) => p.period_start))),
  ].sort();
}

export function validBalance(rows: TeamBalance): boolean {
  const percent = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100;
  return (
    rows.length > 0 &&
    rows.every(
      (row) =>
        percent(row.default_occupation) &&
        row.periods.every((p) => percent(p.occupation)) &&
        new Set(row.periods.map((p) => p.period_start)).size ===
          row.periods.length,
    ) &&
    sumFor(rows) <= 100 &&
    weeksIn(rows).every((w) => sumFor(rows, w) <= 100)
  );
}
