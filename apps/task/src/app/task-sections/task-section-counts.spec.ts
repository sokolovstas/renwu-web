import { computeTaskSectionCounts, subtaskCount } from './task-section-counts';

describe('computeTaskSectionCounts', () => {
  it('returns zeros for empty issue', () => {
    const counts = computeTaskSectionCounts({}, null);
    expect(Object.keys(counts)).toHaveLength(10);
    expect(counts['renwu-task-custom-fields']).toBe(0);
    expect(counts['renwu-task-todo']).toBe(0);
    expect(counts['renwu-task-links']).toBe(0);
    expect(counts['renwu-task-related']).toBe(0);
    expect(counts['renwu-task-attachments']).toBe(0);
    expect(counts['renwu-task-time-log']).toBe(0);
    expect(counts['renwu-task-sub-task']).toBe(0);
  });

  it('counts todos, attachments, links and related', () => {
    const counts = computeTaskSectionCounts(
      {
        todos: [{ description: 'a' }, { description: 'b' }],
        attachments: [{ id: '1' }, { id: '2' }],
        time_logs: [{ duration: 60 }],
        links: {
          parent: [{ key: 'P-1' }],
          prev_issue: [{ key: 'P-2' }],
          next_issue: [],
          related: [{ key: 'R-1' }, { key: 'R-2' }],
        },
      },
      { childs_total: 4 },
      { externalLinks: 5 },
    );
    expect(counts['renwu-task-todo']).toBe(2);
    expect(counts['renwu-task-attachments']).toBe(2);
    expect(counts['renwu-task-time-log']).toBe(1);
    expect(counts['renwu-task-links']).toBe(2);
    expect(counts['renwu-task-custom-fields']).toBe(5);
    expect(counts['renwu-task-related']).toBe(2);
    expect(counts['renwu-task-sub-task']).toBe(4);
  });

  it('uses pending subtasks when childs_total is missing', () => {
    const counts = computeTaskSectionCounts({}, null, { pendingSubtasks: 3 });
    expect(counts['renwu-task-sub-task']).toBe(3);
  });

  it('prefers loaded childs total over zero on issue payload', () => {
    const counts = computeTaskSectionCounts(
      {},
      { childs_total: 0 },
      { loadedChildsTotal: 10 },
    );
    expect(counts['renwu-task-sub-task']).toBe(10);
  });

  it('does not resurrect stale counts when the final child was removed', () => {
    const counts = computeTaskSectionCounts(
      {},
      { id: '1', childs_total: 4, childs: [{}] },
      { loadedChildsTotal: 0 },
    );
    expect(counts['renwu-task-sub-task']).toBe(0);
    expect(subtaskCount({ childs_total: 0, childs: [{}, {}] })).toBe(2);
  });

  it('counts only staged children on a new issue', () => {
    const counts = computeTaskSectionCounts(
      {},
      { id: 'new', childs_total: 9 },
      { pendingSubtasks: 2 },
    );
    expect(counts['renwu-task-sub-task']).toBe(2);
  });

  it('passes through the documents total, defaulting to 0', () => {
    expect(computeTaskSectionCounts({}, null)['renwu-task-documents']).toBe(0);
    expect(
      computeTaskSectionCounts({}, null, { documentsTotal: 3 })[
        'renwu-task-documents'
      ],
    ).toBe(3);
  });
});
