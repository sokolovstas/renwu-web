import { inject } from '@angular/core';
import { ISelectItem, ISelectModel, SelectModelBase } from '@renwu/components';
import { firstValueFrom } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { DictionariesDestinations } from '../settings/dictionary.model';

export interface CommonDictionary {
  id: string;
  title: string;
  label: string;
}
export class SelectModelDictionary
  extends SelectModelBase<CommonDictionary>
  implements ISelectModel<CommonDictionary>
{
  private dataService = inject(RwDataService);
  private dictionaryName: DictionariesDestinations;

  constructor(dictionaryName: DictionariesDestinations) {
    super();
    this.dictionaryName = dictionaryName;
  }

  override dataHandler = async (page: number) => {
    const query = this.searchString.trim().toLocaleLowerCase();
    const result = await firstValueFrom(
      this.dataService.getDictionaryOptions<CommonDictionary>(
        this.dictionaryName,
        '',
        {},
        page + 1,
      ),
    );
    const items = (result.results ?? [])
      .filter(
        (i) =>
          !query ||
          [i.label, i.title].some((text) =>
            text?.toLocaleLowerCase().includes(query),
          ),
      )
      .map((i) => this.convertDataToItemHandler(i));
    return { items, hasNext: !!result.next };
  };
  override convertDataToItemHandler = (
    data: CommonDictionary,
  ): ISelectItem<CommonDictionary> => {
    return { id: data.id, label: data.title || data.label, item: data };
  };
  override convertItemToDataHandler = (
    value: ISelectItem<CommonDictionary>,
  ): CommonDictionary => {
    return value?.item;
  };
}
