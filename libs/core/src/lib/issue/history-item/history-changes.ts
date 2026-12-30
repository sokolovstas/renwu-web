import { Change, diffWordsWithSpace } from 'diff';
import { Status } from '../../settings/dictionary.model';
import { User } from '../../user/user.model';
import { Issue, IssueChangeEvent, PulseIssueChangeEvent } from '../issue.model';

interface HistoryValue {
  text?: string;
  translated?: string;
  status?: Status;
  user?: User;
  date?: string;
  seconds?: number;
  estimate?: boolean;
  issue?: Pick<Issue, 'id' | 'key' | 'title'>;
}
export interface HistoryRow {
  label: string;
  before?: HistoryValue;
  after?: HistoryValue;
  diff?: Change[];
}

type Raw = Record<string, unknown>;
// A document held in a Mongo interface field can be encoded as a list of
// BSON key/value pairs. Decode just that document, never arbitrary arrays.
function object(value: unknown): Raw {
  if (!value || typeof value !== 'object') return {};
  if (!Array.isArray(value)) return value as Raw;
  if (
    !value.every(
      (pair) => typeof pair?.Key === 'string' && Object.hasOwn(pair, 'Value'),
    )
  )
    return {};
  return Object.fromEntries(value.map(({ Key, Value }) => [Key, Value]));
}
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value.filter((v) => v != null) : [];

function date(value: unknown): string {
  return text(value) || text(object(value)['time']);
}

// Current events carry seconds, while legacy events contain a duration in milliseconds.
function seconds(value: unknown): number | undefined {
  const duration = object(value)['duration'];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof duration === 'number' && Number.isFinite(duration))
    return duration / 1000;
  return undefined;
}

function words(previous: string, next: string): Change[] {
  if (previous === next) return [];
  // Keep pasted documents from monopolizing the UI when every word changed.
  const result =
    previous.length + next.length < 50000
      ? diffWordsWithSpace(previous, next, { maxEditLength: 500 })
      : undefined;
  return (
    result ??
    [
      { removed: true, value: previous },
      { added: true, value: next },
    ].filter((part) => !!part.value)
  );
}

// Give the first edit enough context to be readable even when it is near
// the end of a long description. Keep the original parts for expansion.
export function historyPreview(parts: Change[]): Change[] | undefined {
  if (!parts?.length) return undefined;
  const length = parts.reduce((total, part) => total + part.value.length, 0);
  if (
    length <= 180 &&
    parts
      .map((part) => part.value)
      .join('')
      .split('\n').length <= 4
  )
    return undefined;
  const preview: Change[] = [];
  let remaining = 180;
  for (const [index, part] of parts.entries()) {
    const context = !part.added && !part.removed;
    const limit = Math.min(context ? 36 : 72, remaining);
    let value = part.value;
    const clipped = value.length > limit;
    if (clipped) {
      value =
        index === 0 && context
          ? '…' +
            value
              .slice(-limit)
              .replace(/^[\uDC00-\uDFFF]/, '')
              .replace(/^\S+\s/, '')
          : value.slice(0, limit).replace(/[\uD800-\uDBFF]$/, '') + '…';
    }
    remaining -= Math.min(limit, value.length);
    if (!remaining && !clipped && index < parts.length - 1) value += '…';
    preview.push({ ...part, value: value.replace(/\s+/g, ' ') });
    // Keep short gaps (including spaces between changed words) in the excerpt.
    if (remaining <= 0 || (index > 0 && context && clipped)) break;
  }
  return preview;
}

const fields: Record<string, string> = {
  status: 'status',
  type: 'type',
  priority: 'priority',
  resolution: 'resolution',
  estimated_time: 'estimated-time',
  completion: 'completion',
  labels: 'labels',
  affected_versions: 'affected-version',
  skill: 'skill',
  assignes: 'assignee',
  container: 'project',
  date_start: 'date-start',
  date_end: 'date-end',
  time_logged: 'time-logged',
  milestones: 'milestones',
  description: 'description',
  title: 'title',
  watchers: 'watchers',
  todos: 'todo',
  attachments: 'attachment',
  auto_scheduling: 'scheduling-type',
  time_logs: 'time-log',
  reporter: 'reporter',
  custom_fields: 'custom-fields',
};

function user(value: Raw): HistoryValue {
  // A missing id in rwFormatUser resolves to the current user.
  const id = text(value['id']) || text(value['_id']);
  if (!id) return { text: text(value['full_name']) || text(value['username']) };
  return {
    user: {
      id,
      full_name: text(value['full_name']),
      username: text(value['username']),
    },
  };
}

function scalar(field: string, value: unknown): HistoryValue | undefined {
  if (value == null || value === '') return undefined;
  const data = object(value);
  switch (field) {
    case 'status':
    case 'resolution':
      if (
        typeof data['label'] === 'string' &&
        typeof data['color'] === 'string'
      )
        return { status: data as unknown as Status };
      return { text: text(data['label']) || text(value) };
    case 'priority':
    case 'type':
      return {
        text: [text(data['symbol']), text(data['label']) || text(value)]
          .filter(Boolean)
          .join(' '),
      };
    case 'estimated_time':
    case 'time_logged':
      return { seconds: seconds(value), estimate: field === 'estimated_time' };
    case 'date_start':
    case 'date_end':
      return { date: date(value) };
    case 'completion':
      return { text: typeof value === 'number' ? value + '%' : text(value) };
    case 'container':
      return { text: text(data['title']) || text(data['key']) };
    case 'auto_scheduling':
      return {
        translated: value
          ? 'core.history-item-scheduling-auto'
          : 'core.history-item-scheduling-manual',
      };
    case 'reporter':
      return user(data);
    case 'skill':
      return {
        text: Array.isArray(value) ? value.map(text).join(', ') : text(value),
      };
    default:
      return undefined;
  }
}

function entry(field: string, value: unknown): HistoryValue {
  const data = object(value);
  switch (field) {
    case 'watchers':
    case 'assignes':
      return user(data);
    case 'attachments':
      return { text: text(data['file_name']) };
    case 'links':
      return {
        issue: {
          id: text(data['id']) || text(data['_id']),
          key: text(data['key']),
          title: text(data['title']),
        },
      };
    case 'time_logs':
      return {
        date: date(data['date_created']),
        seconds: seconds(data['value']),
      };
    case 'todos':
      return {
        text: (data['is_done'] ? '✓ ' : '○ ') + text(data['description']),
      };
    default:
      return { text: text(data['title']) || text(value) };
  }
}

function listRows(
  label: string,
  field: string,
  previous: unknown,
  next: unknown,
  idField: string,
): HistoryRow[] {
  const oldItems = list(previous);
  const newItems = list(next);
  const key = (value: unknown) => {
    const v = object(value);
    return (
      text(v[idField]) ||
      text(v['id']) ||
      text(v['_id']) ||
      text(v['key']) ||
      date(v['date_created']) ||
      text(v['description']) ||
      text(v['username']) ||
      text(v['file_name']) ||
      text(v['title']) ||
      text(value)
    );
  };
  const rows: HistoryRow[] = [];
  const pending = new Map<string, HistoryValue[]>();
  for (const item of oldItems) {
    const id = key(item);
    if (!pending.has(id)) pending.set(id, []);
    pending.get(id).push(entry(field, item));
  }
  for (const value of newItems) {
    const before = pending.get(key(value))?.shift();
    const after = entry(field, value);
    if (!before) {
      rows.push({ label, after });
      continue;
    }
    if (
      (field === 'time_logs' && before.seconds !== after.seconds) ||
      (field === 'todos' && before.text !== after.text)
    )
      rows.push({ label, before, after });
  }
  for (const group of pending.values())
    for (const before of group) rows.push({ label, before });
  return rows;
}

const actions: Record<string, string> = {
  issue_create: 'history-created',
  issue_delete: 'history-deleted',
  issue_favorite: 'history-item-add-to-favorites',
  issue_unfavorite: 'history-item-remove-from-favorites',
};

export function isVisibleHistoryEvent(
  event: IssueChangeEvent | PulseIssueChangeEvent,
): boolean {
  return (
    !!event &&
    (!event.type ||
      Object.hasOwn(actions, event.type) ||
      ['issue_update', 'issue_transition', 'issue_timelog'].includes(
        event.type,
      ))
  );
}

export function historyRows(
  event: IssueChangeEvent | PulseIssueChangeEvent,
  idField = 'id',
): HistoryRow[] {
  if (!isVisibleHistoryEvent(event)) return [];
  if (event.type && Object.hasOwn(actions, event.type))
    return [{ label: 'core.' + actions[event.type] }];
  const rows: HistoryRow[] = [];
  for (const change of list(event.fields_changes)) {
    const data = object(change);
    const field = text(data['field_name']);
    const previous = data['old_value'],
      next = data['new_value'];
    if (field === 'links') {
      const before = object(previous);
      const after = object(next);
      const start = rows.length;
      for (const [name, kind] of Object.entries({
        next_issue: 'next',
        prev_issue: 'prev',
        related: 'related',
        parent: 'parent',
      })) {
        rows.push(
          ...listRows(
            'core.history-link-' + kind,
            field,
            before[name],
            after[name],
            idField,
          ),
        );
      }
      if (rows.length === start)
        rows.push({ label: 'core.history-item-field-links' });
      continue;
    }
    if (!Object.hasOwn(fields, field)) continue;
    const label = 'core.history-item-field-' + fields[field];
    switch (field) {
      case 'description':
      case 'title': {
        const diff = words(text(previous), text(next));
        if (diff.length) rows.push({ label, diff });
        break;
      }
      case 'watchers':
      case 'assignes':
      case 'labels':
      case 'affected_versions':
      case 'milestones':
      case 'attachments':
      case 'time_logs':
      case 'todos': {
        const changes = listRows(label, field, previous, next, idField);
        if (changes.length) rows.push(...changes);
        else rows.push({ label });
        break;
      }
      case 'custom_fields':
        rows.push({ label });
        break;
      default:
        rows.push({
          label,
          before: scalar(field, previous),
          after: scalar(field, next),
        });
    }
  }
  return rows.length ? rows : [{ label: 'core.history-updated' }];
}
