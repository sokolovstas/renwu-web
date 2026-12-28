import { Issue, Team, monday, WEEK_MS } from '@renwu/core';

type Totals = { project: number; all: number };
export type WeeklyLogs = Map<string, Map<number, Totals>>;

// The workload API includes planned tasks. Only the original author's time logs
// count here, even when the task has been reassigned or is now closed.
export function collectHours(
  result: WeeklyLogs,
  issues: Issue[],
  members: Set<string>,
  current: boolean,
) {
  for (const issue of issues) {
    for (const entry of issue.time_logs ?? []) {
      const id = entry.author?.id;
      if (!members.has(id) || !Number.isFinite(entry.value) || entry.value <= 0)
        continue;
      const start =
        entry.date_started && !entry.date_started.startsWith('0001-')
          ? entry.date_started
          : entry.date_created;
      if (!start || start.startsWith('0001-')) continue;
      let time = Date.parse(start);
      if (!Number.isFinite(time)) continue;
      const end = time + entry.value * 1000;
      if (!Number.isFinite(end)) continue;
      const weeks = result.get(id) ?? new Map<number, Totals>();
      result.set(id, weeks);
      while (time < end) {
        const week = monday(time);
        const until = Math.min(end, week + WEEK_MS);
        const total = weeks.get(week) ?? { project: 0, all: 0 };
        total.all += until - time;
        if (current) total.project += until - time;
        weeks.set(week, total);
        time = until;
      }
    }
  }
}

export function weeklyPlan(member: Team, week: number): number | null {
  if (!member.worker) return null;
  const slots = member.occupation_slots ?? [];
  const specific = slots.find((s) => Date.parse(s.slot_start) === week);
  const base = slots.find(
    (s) => !s.slot_start || s.slot_start.startsWith('0001-'),
  );
  return (specific ?? base)?.slot_occupation ?? null;
}

export function weeklyActual(logs: WeeklyLogs, id: string, week: number) {
  const t = logs.get(id)?.get(week);
  if (!t?.all) return null;
  return {
    percent: Math.round((1000 * t.project) / t.all) / 10,
    project: Math.round(t.project / 360000) / 10,
    all: Math.round(t.all / 360000) / 10,
  };
}
