import { BoardGroup, BoardGroupConfig } from '../board.model';

export interface BoardAxis {
  config: BoardGroupConfig;
  groups: BoardGroup[];
}

export interface BoardGrid {
  rows: BoardAxis;
  columns: BoardAxis;
  cells: Map<BoardGroup, BoardGroup[]>;
}

/** Join by group id, never by position: sparse lanes need the same column order. */
export function buildGrid(
  root: BoardGroup,
  order: (axis: BoardAxis) => BoardGroup[],
): BoardGrid | null {
  const outer = root.config;
  const inner = root.groups[0]?.config;
  if (
    !outer ||
    !inner ||
    outer.groupOnly ||
    inner.groupOnly ||
    outer.view.id === inner.view.id
  )
    return null;

  const headers = new Map<string, BoardGroup>();
  const byLane = new Map<BoardGroup, Map<string, BoardGroup>>();
  const seen = new Map<BoardGroup, Set<string>>();
  for (const lane of root.groups) {
    const cells = new Map<string, BoardGroup>();
    byLane.set(lane, cells);
    // A leaf can still contain issues when its grouping field is unset.
    if (!lane.groups.length && lane.items.length) return null;
    for (const cell of lane.groups) {
      cells.set(cell.id, cell);
      let header = headers.get(cell.id);
      if (!header) {
        header = Object.assign(new BoardGroup(inner), {
          uid: root.uid + '-axis-' + inner.field.id + '-' + cell.id,
          id: cell.id,
          label: cell.label,
          sort: cell.sort,
          issue: { ...root.issue, ...cell.localIssue },
          localIssue: cell.localIssue,
          parent: root,
          collapsed: cell.collapsed,
          wipLimit: cell.wipLimit,
        });
        headers.set(cell.id, header);
        seen.set(header, new Set());
      }
      const ids = seen.get(header);
      for (const issue of cell.items) {
        if (!ids.has(issue.id)) {
          ids.add(issue.id);
          header.items.push(issue);
        }
      }
    }
  }
  if (!headers.size) return null;

  const first = {
    config: outer,
    groups: order({ config: outer, groups: root.groups }),
  };
  const second = {
    config: inner,
    groups: order({ config: inner, groups: [...headers.values()] }),
  };
  const transpose = outer.view.id === 'columns';
  const rows = transpose ? second : first;
  const columns = transpose ? first : second;
  const cells = new Map<BoardGroup, BoardGroup[]>();
  for (const row of rows.groups) {
    cells.set(
      row,
      columns.groups.map((column) => {
        const lane = transpose ? column : row;
        const header = transpose ? row : column;
        const existing = byLane.get(lane).get(header.id);
        if (existing) return existing;
        // An empty intersection is still a valid add/drop target. Never copy
        // the outer issue fields of the lane that first supplied this header.
        return Object.assign(new BoardGroup(undefined), {
          uid: lane.uid + '-' + header.id,
          id: header.id,
          label: header.label,
          issue: { ...lane.issue, ...header.localIssue },
          parent: lane,
        });
      }),
    );
  }
  return { rows, columns, cells };
}
