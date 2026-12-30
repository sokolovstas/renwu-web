import { inject } from '@angular/core';
import { ISelectItem, SelectModelBase } from '@renwu/components';
import { firstValueFrom } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { Status } from '../settings/dictionary.model';

export class SelectModelTransition extends SelectModelBase<Status> {
  id = '';
  private readonly dataService = inject(RwDataService);
  setScope(id: string) {
    this.id = id;
  }
  override dataHandler = async (): Promise<ISelectItem<Status>[]> => {
    if (!this.id || this.id === 'new') return [];
    const items = await firstValueFrom(
      this.dataService.getIssueTransitions(this.id),
    );
    const search = this.searchString.trim().toLocaleLowerCase();
    return (items ?? [])
      .filter(
        (item) =>
          item?.to?.id &&
          [item.label, item.to.label].some((value) =>
            value?.toLocaleLowerCase().includes(search),
          ),
      )
      .map((item) => this.convertDataToItemHandler(item.to));
  };
  override convertDataToItemHandler = (data: Status): ISelectItem<Status> => ({
    id: data.id,
    label: data.label,
    item: data,
  });
  override convertItemToDataHandler = (value: ISelectItem<Status>): Status =>
    value?.item;
}
