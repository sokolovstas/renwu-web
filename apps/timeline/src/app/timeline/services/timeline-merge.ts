import type { Issue, IssueGroup } from '@renwu/core';

function groupName(group: IssueGroup): string {
  const key = group.key;
  if (!key) return '';
  if ('username' in key) return key.username || '';
  if ('label' in key) return key.label || '';
  return 'title' in key ? key.title || '' : '';
}

// The container API already sorted the children. Only roots from different
// projects need to be interleaved in each common group.
export function mergeTimelineGroups(
  batches: IssueGroup[][],
  grouping: string,
  sort: string,
): IssueGroup[] {
  if (batches.length === 1) return batches[0];
  const groups = new Map<string, IssueGroup>();
  for (const batch of batches) {
    for (const group of batch) {
      if (!group.issues?.length) continue;
      const id = group.key?.id || group.id || '';
      const existing = groups.get(id);
      if (existing) existing.issues.push(...group.issues);
      else groups.set(id, { ...group, issues: [...group.issues] });
    }
  }
  const direction = sort.startsWith('-') ? -1 : 1;
  const value = (issue: Issue) =>
    sort.endsWith('date_start_calc')
      ? Date.parse(issue.date_start_calc || '') || 0
      : (issue.status?.sort ?? 0);
  for (const group of groups.values()) {
    group.issues.sort((a, b) => direction * (value(a) - value(b)));
  }
  return [...groups.values()].sort((a, b) => {
    if (!a.key || !b.key) {
      return (
        (Number(!!a.key) - Number(!!b.key)) * (grouping === 'parent' ? -1 : 1)
      );
    }
    return groupName(a).localeCompare(groupName(b));
  });
}
