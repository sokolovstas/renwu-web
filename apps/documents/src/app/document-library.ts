import { Injectable, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Issue,
  RwDataService,
  RwDocument,
  injectIssueReference,
} from '@renwu/core';
import { Subscription, defaultIfEmpty } from 'rxjs';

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
  private readonly reference = injectIssueReference();
  private readonly watching = new Map<string, Subscription>();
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
        next: (docs: RwDocument[] | null) => {
          if (!docs) {
            this.state.set('error');
            return;
          }
          this.docs.set(docs);
          this.state.set('ready');
          const ids = new Set(docs.map((doc) => doc.issue_id));
          for (const [id, sub] of this.watching) {
            if (ids.has(id)) continue;
            sub.unsubscribe();
            this.watching.delete(id);
          }
          for (const id of ids) this.resolve(id);
        },
        error: () => this.state.set('error'),
      });
  }
  resolve(id?: string) {
    if (!id || this.watching.has(id)) return;
    const sub = this.reference(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((issue) => {
        const found = issue?.id === id;
        this.issues.update((items) => {
          const next = new Map(items);
          if (found) next.set(id, issue);
          else next.delete(id);
          return next;
        });
        this.unavailable.update((ids) => {
          const next = new Set(ids);
          if (found) next.delete(id);
          else next.add(id);
          return next;
        });
      });
    this.watching.set(id, sub);
  }
}
