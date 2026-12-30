import { inject } from '@angular/core';
import { ISelectItem, SelectModelBase } from '@renwu/components';
import { escape } from '@renwu/utils';
import { firstValueFrom } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { Status } from '../settings/dictionary.model';

export class SelectModelTransition extends SelectModelBase<Status> {
  id = '';
  private readonly dataService = inject(RwDataService);
  private options?: ReturnType<SelectModelTransition['loadOptions']>;
  private loadOptions(id: string) {
    return firstValueFrom(this.dataService.getIssueTransitions(id));
  }
  override show(): void {
    this.options = undefined;
    super.show();
  }
  setScope(id: string) {
    this.options = undefined;
    this.id = id;
  }
  override dataHandler = async (): Promise<ISelectItem<Status>[]> => {
    if (!this.id || this.id === 'new') return [];
    const request = (this.options ??= this.loadOptions(this.id));
    const items = await request.catch((error) => {
      if (this.options === request) this.options = undefined;
      throw error;
    });
    const search = this.searchString.trim().toLocaleLowerCase();
    return (items ?? [])
      .filter(
        (item) =>
          item?.to?.id &&
          [item.label, item.to.label].some((value) =>
            value?.toLocaleLowerCase().includes(search),
          ),
      )
      .map(({ to, label }) => ({
        ...this.convertDataToItemHandler(to),
        optionText:
          label && label !== to.label ? label + ' → ' + to.label : to.label,
      }));
  };
  override convertDataToItemHandler = (data: Status): ISelectItem<Status> => ({
    id: data.id,
    label: escape(data.label),
    markerColor: data.color,
    item: data,
  });
  override convertItemToDataHandler = (value: ISelectItem<Status>): Status =>
    value?.item;
}
