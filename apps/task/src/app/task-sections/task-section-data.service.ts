import { Injectable, inject } from '@angular/core';
import { RwIssueService } from '@renwu/core';
import { map, shareReplay } from 'rxjs';

import { normalizeCustomFields } from '../custom-fields/custom-fields';

/** The tab strip and its lazy panels use the same data for the current task. */
@Injectable({ providedIn: 'root' })
export class TaskSectionDataService {
  private readonly issueService = inject(RwIssueService);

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
