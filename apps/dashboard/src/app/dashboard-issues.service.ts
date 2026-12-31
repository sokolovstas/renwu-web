import { toSignal } from '@angular/core/rxjs-interop';
import { startOfDay, isSameDay } from 'date-fns';
import { Injectable, inject } from '@angular/core';
import {
  DashboardWidget,
  Issue,
  RwDataService,
  RwSearchService,
  injectIssueUpdates,
  refreshOn,
} from '@renwu/core';
import {
  Observable,
  catchError,
  of,
  defer,
  finalize,
  map,
  shareReplay,
  timer,
  distinctUntilChanged,
  throwIfEmpty,
} from 'rxjs';
import { MY_WORK_QUERY } from './dashboard.defaults';

// One request per distinct source. Widgets may start empty and gain
// matches in any visible project, including after a reassignment.
@Injectable()
export class DashboardIssuesService {
  readonly today = toSignal(
    timer(60000, 60000).pipe(
      map(() => startOfDay(new Date())),
      distinctUntilChanged((a, b) => isSameDay(a, b)),
    ),
    { initialValue: startOfDay(new Date()) },
  );
  private search = inject(RwSearchService);
  private data = inject(RwDataService);
  private updates = injectIssueUpdates();
  private sources = new Map<string, Observable<Issue[] | null>>();

  issues({ source, query }: DashboardWidget): Observable<Issue[] | null> {
    const filter = query?.trim() || MY_WORK_QUERY;
    const key = source === 'query' ? 'query:' + filter : source;
    const existing = this.sources.get(key);
    if (existing) return existing;
    const stream = defer(() =>
      source === 'recent' || source === 'watcher'
        ? this.data.getUserTasks(source)
        : this.search.search(filter, '').pipe(map((result) => result.issues)),
    ).pipe(
      throwIfEmpty(),
      map((issues) => issues || []),
      catchError(() => of(null as Issue[] | null)),
      refreshOn(this.updates()),
      finalize(() => this.sources.delete(key)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.sources.set(key, stream);
    return stream;
  }
}
