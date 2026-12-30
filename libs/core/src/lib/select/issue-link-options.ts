import { inject } from '@angular/core';
import { ISelectItem, ISelectModel, SelectModelBase } from '@renwu/components';
import { firstValueFrom } from 'rxjs';

import { RwIssueOptionsService } from '../issue/issue-options.service';
import { Issue } from '../issue/issue.model';

/**
 * rw-select model for issue pickers (`Issue`, `IssueLink`).
 * Uses shared {@link RwIssueOptionsService} — empty search shows recent issues.
 */
export class SelectModelIssueLink
  extends SelectModelBase<Issue>
  implements ISelectModel<Issue>
{
  private readonly issueOptions = inject(RwIssueOptionsService);

  constructor() {
    super();
    this.dataHandler = async (page) => {
      const result = await firstValueFrom(
        this.issueOptions.search(this.searchString, { page }),
      );
      return {
        items: (result.results ?? []).map((i) =>
          this.convertDataToItemHandler(i),
        ),
        hasNext: !!result.next,
      };
    };
    this.convertDataToItemHandler = (data: Issue): ISelectItem<Issue> => ({
      id: String(data.id ?? data.key ?? ''),
      label: this.issueOptions.formatLabel(data),
      item: data,
    });
    this.convertItemToDataHandler = (value: ISelectItem<Issue>): Issue =>
      value?.item;
  }
}
