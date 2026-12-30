import { inject } from '@angular/core';
import { ISelectItem, ISelectModel, SelectModelBase } from '@renwu/components';
import { firstValueFrom } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { DictionariesDestinations } from '../settings/dictionary.model';

export class SelectModelStringDictionary
  extends SelectModelBase<string>
  implements ISelectModel<string>
{
  private dataService = inject(RwDataService);
  private dictionaryName: DictionariesDestinations;

  constructor(
    dictionaryName: DictionariesDestinations,
    many?: boolean,
    createNewOption?: boolean,
  ) {
    super();
    this.dictionaryName = dictionaryName;
    this.many = many;
    this.createNewOption = createNewOption;
  }

  override dataHandler = async (page: number) => {
    const query = this.searchString.trim().toLocaleLowerCase();
    const result = await firstValueFrom(
      this.dataService.getDictionaryOptions<string>(
        this.dictionaryName,
        '',
        {},
        page + 1,
      ),
    );
    const items = (result.results ?? [])
      .filter((i) => !query || i.toLocaleLowerCase().includes(query))
      .map((i) => this.convertDataToItemHandler(i));
    return { items, hasNext: !!result.next };
  };
  override convertDataToItemHandler = (data: string): ISelectItem<string> => {
    return { id: data, label: data, item: data };
  };
  override convertItemToDataHandler = (value: ISelectItem<string>): string => {
    return value?.label;
  };
}
