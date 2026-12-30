import { inject } from '@angular/core';
import {
  RedirectCommand,
  ResolveFn,
  createUrlTreeFromSnapshot,
} from '@angular/router';
import { RwDataService, SavedSearchQuery } from '@renwu/core';
import { defaultIfEmpty, map } from 'rxjs';

// Resolve the filter by its own id once, independently of the sidebar catalogue.
export const checkEmptyFilter: ResolveFn<SavedSearchQuery> = (route) => {
  const id = route.paramMap.get('id');
  return inject(RwDataService)
    .getSearchQuery(id)
    .pipe(
      defaultIfEmpty(null),
      map((query) =>
        query?.id
          ? query
          : new RedirectCommand(createUrlTreeFromSnapshot(route, ['..'])),
      ),
    );
};
