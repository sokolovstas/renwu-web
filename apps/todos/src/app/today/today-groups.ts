import type { Issue } from '@renwu/core';
import { parseUtcLike } from '@renwu/utils';

export function todayGroups(issues: Issue[], now: Date, timeZone: string) {
  // A sortable local day avoids fixed-length days at daylight saving boundaries.
  const days = new Intl.DateTimeFormat('sv-SE', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const today = days.format(now);
  const overdue: Issue[] = [];
  const current: Issue[] = [];
  for (const issue of issues) {
    if (
      !issue.key ||
      issue.have_childs ||
      issue.status?.closed ||
      issue.status?.completed
    )
      continue;
    const start =
      parseUtcLike(issue.date_start_calc) ?? parseUtcLike(issue.date_start);
    const end =
      parseUtcLike(issue.date_end_calc) ?? parseUtcLike(issue.date_end);
    if (end && days.format(end) < today) overdue.push(issue);
    else if (
      (start && days.format(start) <= today) ||
      (!start && end && days.format(end) === today)
    )
      current.push(issue);
  }
  return [
    { id: 'overdue', issues: overdue },
    { id: 'today', issues: current },
  ].filter((group) => group.issues.length);
}
