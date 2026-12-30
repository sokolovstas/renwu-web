import { Issue, IssueLinks } from '@renwu/core';

export type TaskSectionCounts = Record<string, number>;

/** Loose form/issue snapshot — only lengths and link arrays are read. */
export type TaskSectionCountSource = {
  todos?: readonly unknown[] | null;
  attachments?: readonly unknown[] | null;
  time_logs?: readonly unknown[] | null;
  links?: Partial<Record<keyof IssueLinks, readonly unknown[]>> | null;
  childs?: readonly unknown[] | null;
  childs_total?: number | null;
};

export function subtaskCount(
  data: TaskSectionCountSource | null | undefined,
): number {
  return Math.max(data?.childs_total ?? 0, data?.childs?.length ?? 0);
}

function linkCount(
  links: TaskSectionCountSource['links'],
  keys: (keyof IssueLinks)[],
): number {
  if (!links) {
    return 0;
  }
  return keys.reduce((sum, key) => sum + (links[key]?.length ?? 0), 0);
}

/**
 * Badge counts for section tabs. Returns 0 when empty (badge hidden).
 * Description is a single text field. History is counted after its first load.
 *
 * `loadedChildsTotal` comes from GET /issue/:id/childs — the issue payload often
 * has childs_total=0 because it is not persisted (bson:"-").
 */
export function computeTaskSectionCounts(
  formValue: TaskSectionCountSource | null | undefined,
  issue: Issue | null | undefined,
  {
    pendingSubtasks = 0,
    loadedChildsTotal,
    documentsTotal = 0,
    externalLinks = 0,
    historyTotal = 0,
  }: {
    pendingSubtasks?: number;
    loadedChildsTotal?: number | null;
    documentsTotal?: number;
    externalLinks?: number;
    historyTotal?: number;
  } = {},
): TaskSectionCounts {
  const links = formValue?.links ?? issue?.links;
  const todos = formValue?.todos ?? issue?.todos;
  const attachments = formValue?.attachments ?? issue?.attachments;
  const timeLogs = formValue?.time_logs ?? issue?.time_logs;
  // A loaded empty list wins over stale child metadata on the issue.
  const childsTotal =
    issue?.id === 'new'
      ? pendingSubtasks
      : (loadedChildsTotal ?? (subtaskCount(issue) || pendingSubtasks));

  return {
    'renwu-task-description': 0,
    'renwu-task-todo': todos?.length ?? 0,
    'renwu-task-links': linkCount(links, [
      'parent',
      'prev_issue',
      'next_issue',
    ]),
    'renwu-task-custom-fields': externalLinks,
    'renwu-task-related': linkCount(links, ['related']),
    'renwu-task-sub-task': childsTotal,
    'renwu-task-attachments': attachments?.length ?? 0,
    'renwu-task-documents': documentsTotal,
    'renwu-task-time-log': timeLogs?.length ?? 0,
    'renwu-task-history': historyTotal,
  };
}
