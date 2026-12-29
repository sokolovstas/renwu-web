export type DashboardWidgetSource =
  | 'query'
  | 'recent'
  | 'watcher'
  | 'milestones';
export type DashboardWidgetCols = 1 | 2;
export type DashboardWidgetDensity = 'compact' | 'normal' | 'detailed';
export type DashboardWidgetGroupBy =
  | 'none'
  | 'agenda'
  | 'brief'
  | 'schedule'
  | 'day'
  | 'status'
  | 'assignee';
export type DashboardWidgetType =
  | 'card'
  | 'list'
  | 'table'
  | 'stripe'
  | 'bar-key'
  | 'bar-color'
  | 'bar-estimate';
export type DashboardWidgetView = 'cards-v' | 'cards-h' | 'cards-hw';
export type DashboardWidgetColor = 'status' | 'priority' | 'type';

export interface DashboardWidget {
  id: string;
  /** Custom title; empty means use `titleKey`. */
  title: string;
  /** i18n key under `dashboard.*` for default widgets. */
  titleKey?: string;
  source: DashboardWidgetSource;
  query: string;
  milestoneIds?: string[];
  cols: DashboardWidgetCols;
  density: DashboardWidgetDensity;
  groupBy: DashboardWidgetGroupBy;
  type?: DashboardWidgetType;
  view?: DashboardWidgetView;
  colorMode?: DashboardWidgetColor;
  hideParents?: boolean;
  showLogs?: boolean;
}

export interface DashboardSettings {
  widgets: DashboardWidget[];
}

export interface Dashboard {
  id?: string;
  title: string;
  author_id?: string;
  shared?: boolean;
  widgets: DashboardWidget[];
}
