import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwDatePipe,
  RwIconComponent,
  RwButtonComponent,
} from '@renwu/components';
import { RwDataService, RwDocument, RwIssueService } from '@renwu/core';
import {
  Observable,
  defaultIfEmpty,
  catchError,
  distinctUntilChanged,
  map,
  of,
  switchMap,
} from 'rxjs';

@Component({
  selector: 'renwu-task-documents',
  standalone: true,
  imports: [
    AsyncPipe,
    RwDatePipe,
    RwIconComponent,
    RwButtonComponent,
    TranslocoPipe,
  ],
  templateUrl: './documents.component.html',
  styleUrl: './documents.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TaskDocumentsComponent {
  private readonly issueService = inject(RwIssueService);
  private readonly dataService = inject(RwDataService);

  readonly issueId$ = this.issueService.issue.pipe(
    map((issue) => issue?.id),
    distinctUntilChanged(),
  );

  documents$: Observable<RwDocument[] | null> = this.issueId$.pipe(
    switchMap((id): Observable<RwDocument[] | null> => {
      if (!id || id === 'new') {
        return of([]);
      }
      return this.dataService.docsListDocuments(String(id)).pipe(
        defaultIfEmpty(null),
        catchError(() => of(null)),
      );
    }),
  );

  createDocument(id: string): void {
    globalThis.open(
      `/document?issue=${encodeURIComponent(id)}`,
      '_blank',
      'noopener,noreferrer',
    );
  }
}
