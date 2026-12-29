import { Injectable, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Issue, RwDataService, RwDocument } from '@renwu/core';
import { take, timeout, catchError, of, defaultIfEmpty } from 'rxjs';

export function documentLabel(doc: RwDocument, issue?: Issue) {
  const suffix = issue?.key && ' (' + issue.key + ')';
  const title = doc.title?.trim() || '';
  return suffix && title.endsWith(suffix)
    ? title.slice(0, -suffix.length) || title
    : title;
}

export interface DocumentGroup {
  id: string;
  issue?: Issue;
  items: { doc: RwDocument; label: string; issue?: Issue }[];
}

export function documentGroups(
  docs: RwDocument[],
  issues: ReadonlyMap<string, Issue>,
  search: string,
  grouped: boolean,
) {
  const terms = search.trim().toLowerCase().split(/\s+/);
  const groups = new Map<string, DocumentGroup>();
  // The API orders by updated_at. First occurrence also orders the groups.
  for (const doc of docs) {
    const issue = issues.get(doc.issue_id);
    const text = [doc.title, issue?.title, issue?.key].join(' ').toLowerCase();
    if (!terms.every((term) => text.includes(term))) continue;
    const id = grouped ? doc.issue_id || '' : '';
    if (!groups.has(id)) groups.set(id, { id, issue, items: [] });
    groups.get(id).items.push({
      doc,
      issue,
      label: documentLabel(doc, issue),
    });
  }
  return [...groups.values()];
}

@Injectable()
export class DocumentLibrary {
  private readonly data = inject(RwDataService);
  private readonly destroyRef = inject(DestroyRef);
  readonly docs = signal<RwDocument[]>([]);
  readonly issues = signal(new Map<string, Issue>());
  readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  private pending = new Set<string>();
  readonly unavailable = signal(new Set<string>());

  record(doc: RwDocument) {
    this.docs.update((docs) => [
      doc,
      ...docs.filter((item) => item.id !== doc.id),
    ]);
    this.resolve(doc.issue_id);
  }

  load() {
    this.state.set('loading');
    this.data
      .docsListDocuments()
      .pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (docs) => {
          if (!docs) {
            this.state.set('error');
            return;
          }
          this.docs.set(docs);
          this.state.set('ready');
          for (const doc of docs) this.resolve(doc.issue_id);
        },
        error: () => this.state.set('error'),
      });
  }
  resolve(id?: string) {
    if (!id || this.pending.has(id) || this.issues().has(id)) return;
    this.pending.add(id);
    // RwDataService coalesces requests from the list and reader into POST /issues.
    this.data
      .getIssuesByIDBackgroundBuffered(id)
      .pipe(
        take(1),
        timeout(10000),
        defaultIfEmpty(null),
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((issue) => {
        this.pending.delete(id);
        if (issue?.id === id)
          this.issues.update((index) => new Map(index).set(id, issue));
        else this.unavailable.update((ids) => new Set(ids).add(id));
      });
  }
}
