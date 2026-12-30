import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent } from '@renwu/components';
import {
  IssueHistoryItemComponent,
  RwDataService,
  RwIssueService,
} from '@renwu/core';
import {
  Subject,
  combineLatest,
  defaultIfEmpty,
  startWith,
  catchError,
  map,
  of,
  switchMap,
} from 'rxjs';

import { sortHistoryEventsNewestFirst } from './history.utils';

@Component({
  selector: 'renwu-task-history',
  standalone: true,
  imports: [
    AsyncPipe,
    IssueHistoryItemComponent,
    TranslocoPipe,
    RwButtonComponent,
  ],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryComponent {
  private readonly issueService = inject(RwIssueService);
  private readonly data = inject(RwDataService);
  readonly reload = new Subject<void>();

  readonly history = combineLatest([
    this.issueService.issue,
    this.reload.pipe(startWith(undefined)),
  ]).pipe(
    switchMap(([issue]) => {
      if (!issue?.id || issue.id === 'new')
        return of({ state: 'new' as const, events: [] });
      return this.data.getIssueEvents(String(issue.id)).pipe(
        map((events) => ({
          state: 'ready' as const,
          events: sortHistoryEventsNewestFirst(events ?? []),
        })),
        defaultIfEmpty({ state: 'failed' as const, events: [] }),
        catchError(() => of({ state: 'failed' as const, events: [] })),
        startWith({ state: 'loading' as const, events: [] }),
      );
    }),
  );
}
