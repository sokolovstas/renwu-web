import { Injectable, inject } from '@angular/core';
import {
  Observable,
  Subject,
  auditTime,
  catchError,
  combineLatest,
  defer,
  distinctUntilChanged,
  finalize,
  map,
  of,
  repeat,
  shareReplay,
  startWith,
  switchMap,
  take,
  tap,
  throwIfEmpty,
} from 'rxjs';
import { Issue } from '../issue/issue.model';
import { RwSearchService } from '../search/search.service';
import { RwWebsocketService } from '../websocket/websocket.service';

export interface IssueListResult {
  state: 'loading' | 'ready' | 'failed';
  issues: Issue[];
}

@Injectable()
export class IssueTableService {
  private readonly socket = inject(RwWebsocketService);
  private readonly retry = new Subject<void>();

  reload(): void {
    this.retry.next();
  }

  watch(search: RwSearchService): Observable<IssueListResult> {
    const view = Symbol('issue-table');
    const queries = search.listOptions.pipe(
      distinctUntilChanged(
        (a, b) => a.queryString === b.queryString && a.hash === b.hash,
      ),
    );
    return combineLatest([queries, this.retry.pipe(startWith(undefined))]).pipe(
      switchMap(([options]): Observable<IssueListResult> => {
        const { queryString, hash } = options;
        if (!queryString && !hash) {
          this.socket.trackList(view, []);
          return of({ state: 'ready', issues: [] });
        }
        let projects: string[] = [];
        return defer(() => search.search(queryString || '', '', hash)).pipe(
          take(1),
          throwIfEmpty(),
          map(
            (data): IssueListResult => ({
              state: 'ready',
              issues: data.issues || [],
            }),
          ),
          tap(({ issues }) => {
            projects = [
              ...new Set(
                issues.map((issue) => issue.container?.id).filter(Boolean),
              ),
            ];
            this.socket.trackList(view, projects);
          }),
          repeat({
            delay: () =>
              this.socket.onIssueEvent(projects).pipe(auditTime(150)),
          }),
          catchError(() => {
            this.socket.trackList(view, []);
            return of<IssueListResult>({ state: 'failed', issues: [] });
          }),
          startWith<IssueListResult>({ state: 'loading', issues: [] }),
        );
      }),
      finalize(() => this.socket.trackList(view, [])),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
  }
}
