import { Injectable } from '@angular/core';
import {
  Observable,
  Subject,
  catchError,
  combineLatest,
  defer,
  distinctUntilChanged,
  map,
  of,
  shareReplay,
  startWith,
  switchMap,
  take,
  throwIfEmpty,
} from 'rxjs';
import { Issue } from '../issue/issue.model';
import { RwSearchService } from '../search/search.service';
import { injectIssueUpdates, refreshOn } from '../websocket/issue-updates';

export interface IssueListResult {
  state: 'loading' | 'ready' | 'failed';
  issues: Issue[];
}

@Injectable()
export class IssueTableService {
  private readonly updates = injectIssueUpdates();
  private readonly retry = new Subject<void>();

  reload(): void {
    this.retry.next();
  }

  watch(search: RwSearchService): Observable<IssueListResult> {
    const queries = search.listOptions.pipe(
      distinctUntilChanged(
        (a, b) => a.queryString === b.queryString && a.hash === b.hash,
      ),
    );
    return combineLatest([queries, this.retry.pipe(startWith(undefined))]).pipe(
      switchMap(([options]): Observable<IssueListResult> => {
        const { queryString, hash } = options;
        if (!queryString && !hash) {
          return of({ state: 'ready', issues: [] });
        }
        return defer(() => search.search(queryString || '', '', hash)).pipe(
          take(1),
          throwIfEmpty(),
          map(
            (data): IssueListResult => ({
              state: 'ready',
              issues: data.issues || [],
            }),
          ),
          catchError(() =>
            of<IssueListResult>({ state: 'failed', issues: [] }),
          ),
          // A saved filter can gain a match from a project absent in the last result.
          refreshOn(this.updates(['*'], 150)),
          startWith<IssueListResult>({ state: 'loading', issues: [] }),
        );
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
  }
}
