export interface CustomFieldLinkItem {
  title: string;
  displayTitle: string;
  url: string;
  source?: string;
  mergeRequest?: string;
}

export interface CustomFieldView {
  key: string;
  labelKey?: string;
  links?: CustomFieldLinkItem[];
  text?: string;
}

export function normalizeCustomFields(
  raw: Record<string, unknown> | undefined | null,
  issueKey?: string,
): CustomFieldView[] {
  if (!raw || typeof raw !== 'object') {
    return [];
  }
  const out: CustomFieldView[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (value == null || value === '') {
      continue;
    }
    if (Array.isArray(value) && value.length === 0) {
      continue;
    }
    const links = (Array.isArray(value) ? value : [value])
      .map((item) => asSingleLink(item, issueKey))
      .filter((item): item is CustomFieldLinkItem => !!item);
    if (links.length) {
      out.push({
        key,
        labelKey: labelKeyFor(key),
        links,
      });
      continue;
    }
    if (
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
    ) {
      out.push({
        key,
        labelKey: labelKeyFor(key),
        text: String(value),
      });
      continue;
    }
    try {
      out.push({
        key,
        labelKey: labelKeyFor(key),
        text: JSON.stringify(value),
      });
    } catch {
      // skip non-serializable
    }
  }
  return out;
}

function labelKeyFor(key: string): string | undefined {
  if (key === 'mentioned_on') {
    return 'task.custom-field-mentioned-on';
  }
  return undefined;
}

function asSingleLink(
  value: unknown,
  issueKey?: string,
): CustomFieldLinkItem | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const obj = value as Record<string, unknown>;
  const text = (key: string) =>
    typeof obj[key] === 'string' ? obj[key].trim() : '';
  const url = text('url');
  const title = text('title') || text('summary') || url;
  if (!title) return null;

  const parsed = webUrl(url);
  const item: CustomFieldLinkItem = {
    title,
    displayTitle: title,
    url: parsed ? url : '',
  };
  const mr = parsed?.pathname.match(
    /^\/(.+?\/[^/]+)\/-\/merge_requests\/(\d+)\/?$/,
  );
  if (mr) {
    item.source = mr[1];
    item.mergeRequest = mr[2];
    item.displayTitle = mergeRequestTitle(title, issueKey);
  } else {
    const relationship = text('relationship');
    item.source =
      text('application') ||
      (relationship.toLowerCase() !== 'mentioned on' && relationship) ||
      parsed?.host;
  }
  return item;
}

function webUrl(url: string): URL | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function mergeRequestTitle(title: string, issueKey?: string): string {
  const subject = title.replace(/^merge request\s*[-–—:]\s*/i, '');
  if (issueKey && subject.startsWith(issueKey)) {
    const rest = subject.slice(issueKey.length);
    if (/^\s*[-–—:]/.test(rest)) {
      return rest.replace(/^\s*[-–—:]\s*/, '') || subject;
    }
  }
  return subject || title;
}
