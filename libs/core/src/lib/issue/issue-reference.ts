import { inject } from '@angular/core';
import {
  Observable,
  catchError,
  defaultIfEmpty,
  defer,
  of,
  startWith,
  switchMap,
  take,
  timeout,
} from 'rxjs';
import { RwDataService } from '../data/data.service';
import { injectIssueUpdates } from '../websocket/issue-updates';
import { Issue } from './issue.model';

// Lightweight references in documents, editor mentions and conversations.
// Keep the rich-text editor and chat history mounted. RwDataService batches
// sibling lookups into the same POST /issues, including on reconnect.
export function injectIssueReference() {
  const data = inject(RwDataService);
  const updates = injectIssueUpdates();

  return (id: string, initial?: Issue): Observable<Issue | null> =>
    updates([id]).pipe(
      startWith(undefined),
      switchMap((_, index) =>
        !index && initial?.id === id
          ? of(initial)
          : defer(() => data.getIssuesByIDBackgroundBuffered(id)).pipe(
              take(1),
              timeout(10000),
              defaultIfEmpty(null),
              catchError(() => of(null)),
            ),
      ),
    );
}
