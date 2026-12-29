import {
  DashboardSettings,
  DashboardWidget,
  DashboardWidgetCols,
  DashboardWidgetDensity,
  DashboardWidgetGroupBy,
  DashboardWidgetSource,
  DashboardWidgetColor,
  DashboardWidgetType,
  DashboardWidgetView,
} from '@renwu/core';

export const MY_WORK_QUERY =
  'assignee = $me completed = false sort = date_start';

export const DEFAULT_MY_WORK_ID = 'default-my-work';
export const DEFAULT_RECENT_ID = 'default-recent';
export const DEFAULT_WATCHED_ID = 'default-watched';

export const SOURCES: DashboardWidgetSource[] = ['query', 'recent', 'watcher'];
export const DENSITIES: DashboardWidgetDensity[] = [
  'compact',
  'normal',
  'detailed',
];
export const GROUPS: DashboardWidgetGroupBy[] = [
  'none',
  'agenda',
  'brief',
  'schedule',
  'day',
  'status',
  'assignee',
];
export const TYPES: DashboardWidgetType[] = [
  'card',
  'list',
  'table',
  'stripe',
  'bar-key',
  'bar-color',
  'bar-estimate',
];
export const VIEWS: DashboardWidgetView[] = ['cards-v', 'cards-h', 'cards-hw'];
export const COLORS: DashboardWidgetColor[] = ['status', 'priority', 'type'];

export function preferredView(type: DashboardWidgetType): DashboardWidgetView {
  return type?.startsWith('bar-') || type === 'card' ? 'cards-hw' : 'cards-v';
}

export const PRESETS = {
  tasks: { type: 'list' },
  workload: { type: 'bar-estimate', groupBy: 'assignee', hideParents: true },
  statuses: { type: 'bar-color', groupBy: 'status' },
} satisfies Record<string, Partial<DashboardWidget>>;

export function createPreset(key: keyof typeof PRESETS): DashboardWidget {
  const preset = PRESETS[key];
  return createQueryWidget({
    ...preset,
    titleKey: key === 'tasks' ? 'new-widget' : key,
    view: preferredView(preset.type),
  });
}

function newId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `widget-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function defaultWidgets(): DashboardWidget[] {
  return [
    {
      id: DEFAULT_MY_WORK_ID,
      title: '',
      titleKey: 'my-work',
      source: 'query',
      query: MY_WORK_QUERY,
      cols: 2,
      density: 'normal',
      groupBy: 'schedule',
    },
    {
      id: DEFAULT_RECENT_ID,
      title: '',
      titleKey: 'recently-opened',
      source: 'recent',
      query: '',
      cols: 1,
      density: 'compact',
      groupBy: 'none',
    },
    {
      id: DEFAULT_WATCHED_ID,
      title: '',
      titleKey: 'watched',
      source: 'watcher',
      query: '',
      cols: 1,
      density: 'compact',
      groupBy: 'none',
    },
  ];
}

export function createQueryWidget(
  partial: Partial<DashboardWidget> = {},
): DashboardWidget {
  return {
    id: newId(),
    title: '',
    titleKey: 'new-widget',
    source: 'query',
    query: MY_WORK_QUERY,
    cols: 1,
    density: 'compact',
    groupBy: 'none',
    ...partial,
  };
}

function asSource(value: unknown): DashboardWidgetSource {
  if (value === 'milestones') return value;
  return SOURCES.includes(value as DashboardWidgetSource)
    ? (value as DashboardWidgetSource)
    : 'query';
}

function asCols(value: unknown): DashboardWidgetCols {
  return value === 2 || value === '2' ? 2 : 1;
}

function asDensity(value: unknown): DashboardWidgetDensity {
  return DENSITIES.includes(value as DashboardWidgetDensity)
    ? (value as DashboardWidgetDensity)
    : 'compact';
}

function asGroupBy(value: unknown): DashboardWidgetGroupBy {
  return GROUPS.includes(value as DashboardWidgetGroupBy)
    ? (value as DashboardWidgetGroupBy)
    : 'none';
}

export function sanitizeWidget(
  raw: Partial<DashboardWidget> | null | undefined,
): DashboardWidget | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const id = typeof raw.id === 'string' && raw.id ? raw.id : newId();
  const type = TYPES.includes(raw.type) ? raw.type : 'list';
  return {
    id,
    type,
    view: VIEWS.includes(raw.view) ? raw.view : preferredView(type),
    colorMode: COLORS.includes(raw.colorMode) ? raw.colorMode : 'status',
    hideParents: raw.hideParents === true,
    showLogs: raw.showLogs === true,
    title: typeof raw.title === 'string' ? raw.title : '',
    titleKey: typeof raw.titleKey === 'string' ? raw.titleKey : undefined,
    source: asSource(raw.source),
    ...(raw.source === 'milestones'
      ? {
          milestoneIds: Array.isArray(raw.milestoneIds)
            ? [
                ...new Set(
                  raw.milestoneIds.filter(
                    (id) => typeof id === 'string' && !!id.trim(),
                  ),
                ),
              ]
            : [],
        }
      : {}),
    query: typeof raw.query === 'string' ? raw.query : MY_WORK_QUERY,
    cols: asCols(raw.cols),
    density: asDensity(raw.density),
    groupBy: asGroupBy(raw.groupBy),
  };
}

export function widgetsFromSettings(
  settings: DashboardSettings | undefined,
): DashboardWidget[] {
  const raw = settings?.widgets;
  if (!Array.isArray(raw)) {
    return defaultWidgets();
  }
  const widgets = raw
    .map((item) => sanitizeWidget(item))
    .filter((item): item is DashboardWidget => !!item);
  const ids = new Set<string>();
  for (const widget of widgets) {
    if (ids.has(widget.id)) widget.id = newId();
    ids.add(widget.id);
  }
  return widgets;
}

export function reorderWidgets(
  widgets: DashboardWidget[],
  fromIndex: number,
  toIndex: number,
): DashboardWidget[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= widgets.length ||
    toIndex >= widgets.length
  ) {
    return widgets;
  }
  const next = [...widgets];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
