import {
  ListOptionsFilters,
  TimelineHierarchyMode,
  TimelineScaleTick,
  TimelineTicksId,
} from '@renwu/core';

export interface TimelineSettings {
  /** Table row label font (px); derived from `issueRowHeightPx`. */
  fontSize: number;
  grouping: string;
  /** `subtasks` keeps parent trees; `leaves` shows only terminal issues. */
  hierarchyMode: TimelineHierarchyMode;

  scaleTick: TimelineTicksId;
  scale: number;
  oldScale: number;
  scaleValue: number;

  tableWidth: number;
  /** Issue / graph row height (px); bars scale with this. */
  issueRowHeightPx: number;
  mobileIssueRowHeightPx?: number;
  /** Roadmap milestone track height (px); code default only — not persisted. */
  milestoneRowHeightPx: number;
  showMilestones: boolean;
  showWorkforce: boolean;
  /** When false, table column width is 0 (graph uses full width). */
  showTable: boolean;
  showTitleRight: boolean;

  workforceHeight: { id: string; value: number } | null;

  sort: ListOptionsFilters['sort'];

  open_index: Record<string, boolean>;
  open_index_group: Record<string, boolean>;

  ticks: TimelineScaleTick[];
}

