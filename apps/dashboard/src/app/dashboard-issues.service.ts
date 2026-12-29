import { toSignal } from '@angular/core/rxjs-interop';
import { startOfDay, isSameDay } from 'date-fns';
import { Injectable, inject } from '@angular/core';
import {
  DashboardWidget,
  Issue,
  RwDataService,
  RwSearchService,
  RwWebsocketService,
} from '@renwu/core';
import {
  Observable,
  auditTime,
  defer,
  finalize,
  map,
  repeat,
  shareReplay,
  tap,
  timer,
  distinctUntilChanged,
  throwIfEmpty,
} from 'rxjs';
import { MY_WORK_QUERY } from './dashboard.defaults';

// One subscription per source on the page. Register the union of visible
// projects so finishing a widget load doesn't unsubscribe its neighbours.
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
  private socket = inject(RwWebsocketService);
  private sources = new Map<string, Observable<Issue[]>>();
  private projects = new Map<string, Set<string>>();

  issues({ source, query }: DashboardWidget): Observable<Issue[]> {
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
      tap((issues) => {
        this.projects.set(
          key,
          new Set(issues.map((issue) => issue.container?.id).filter(Boolean)),
        );
        this.updateView();
      }),
      repeat({ delay: () => this.socket.onIssueEvent().pipe(auditTime(250)) }),
      finalize(() => {
        this.sources.delete(key);
        this.projects.delete(key);
        this.updateView();
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.sources.set(key, stream);
    return stream;
  }
  private updateView() {
    this.socket.clearId('issuelist');
    for (const ids of this.projects.values())
      for (const id of ids) this.socket.pushId('issuelist', id);
    this.socket.sendView();
  }
}
