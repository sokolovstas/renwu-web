import { Injectable, inject } from '@angular/core';
import {
  isVisibleHistoryEvent,
  RwDataService,
  RwIssueService,
} from '@renwu/core';
import {
  Observable,
  Subject,
  catchError,
  defaultIfEmpty,
  distinctUntilChanged,
  filter,
  map,
  of,
  shareReplay,
  startWith,
  switchMap,
} from 'rxjs';

import { sortHistoryEventsNewestFirst } from '../history/history.utils';
import { normalizeCustomFields } from '../custom-fields/custom-fields';

type SectionResult<T> =
  | { state: 'new' | 'loading' | 'failed'; data?: never }
  | { state: 'ready'; data: T };

/** Reset previous results immediately, even when the API completes without emitting. */
function loadSection<T>(
  issueIds: Observable<string | undefined>,
  reload: Observable<string>,
  fetch: (id: string) => Observable<T>,
): Observable<SectionResult<T>> {
  return issueIds.pipe(
    switchMap((id) => {
      if (!id || id === 'new') return of({ state: 'new' as const });
      return reload.pipe(
        filter((target) => target === id),
        startWith(id),
        switchMap(() =>
          fetch(id).pipe(
            map((data) => ({ state: 'ready' as const, data })),
            defaultIfEmpty({ state: 'failed' as const }),
            catchError(() => of({ state: 'failed' as const })),
            startWith({ state: 'loading' as const }),
          ),
        ),
      );
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
}

/** The tab strip and its lazy panels use the same data for the current task. */
@Injectable({ providedIn: 'root' })
export class TaskSectionDataService {
  private readonly issueService = inject(RwIssueService);

  private readonly api = inject(RwDataService);
  readonly issueId$ = this.issueService.issue.pipe(
    map((issue) => issue?.id),
    distinctUntilChanged(),
  );

  readonly reloadChildren = new Subject<string>();
  readonly children$ = loadSection(
    this.issueService.issue.pipe(map((issue) => issue?.id)),
    this.reloadChildren,
    (id) => this.api.getChildIssues(id),
  );

  readonly reloadHistory = new Subject<string>();
  readonly history$ = loadSection(
    this.issueService.issue.pipe(map((issue) => issue?.id)),
    this.reloadHistory,
    (id) =>
      this.api
        .getIssueEvents(id)
        .pipe(
          map((events) =>
            sortHistoryEventsNewestFirst(
              (events ?? []).filter(isVisibleHistoryEvent),
            ),
          ),
        ),
  );

  readonly reloadDocuments = new Subject<string>();
  readonly documents$ = loadSection(this.issueId$, this.reloadDocuments, (id) =>
    this.api.docsListDocuments(id),
  );

  readonly customFields$ = this.issueService.issue.pipe(
    map((issue) => {
      const fields = normalizeCustomFields(issue?.custom_fields, issue?.key);
      const linkCount = fields.reduce(
        (total, field) =>
          total + (field.links?.filter((link) => link.url).length ?? 0),
        0,
      );
      return { fields, linkCount };
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
}
