import type { Container, Issue } from '@renwu/core';

export interface TreeRow {
  id: string;
  depth: number;
  title: string;
  branch: boolean;
  children: number;
  issue?: Issue;
}

export function buildTreeRows(container: Container, roots: Issue[]): TreeRow[] {
  const group: TreeRow = {
    id: 'project-' + container.id,
    title: container.title || container.key,
    depth: 0,
    branch: true,
    children: 0,
  };
  const rows = [group];
  const seen = new Set<string>();
  const stack = roots.map((issue) => ({ issue, depth: 1 })).reverse();
  while (stack.length) {
    const { issue, depth } = stack.pop();
    const key = issue?.id || issue?.key;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const children = issue.childs || [];
    rows.push({
      id: container.id + '/' + key,
      depth,
      issue,
      title: issue.key || issue.title,
      branch: children.length > 0,
      children: children.length,
    });
    for (let index = children.length - 1; index >= 0; index--) {
      stack.push({ issue: children[index], depth: depth + 1 });
    }
  }
  group.children = rows.length - 1;
  return group.children ? rows : [];
}

export function visibleTreeRows(
  rows: TreeRow[],
  collapsed: ReadonlySet<string>,
): TreeRow[] {
  let hiddenBelow = Infinity;
  return rows.filter((row) => {
    if (row.depth > hiddenBelow) return false;
    hiddenBelow = collapsed.has(row.id) ? row.depth : Infinity;
    return true;
  });
}
