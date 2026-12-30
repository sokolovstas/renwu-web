import { ISelectItem, SelectModelBase } from '@renwu/components';
import { escape } from '@renwu/utils';
import { firstValueFrom } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { SavedSearchQuery } from '../search/search.model';

export class SelectModelFilter extends SelectModelBase<SavedSearchQuery> {
  constructor(dataService: Pick<RwDataService, 'getSearchQueries'>) {
    super();
    this.dataHandler = async () => {
      const search = this.searchString.trim().toLocaleLowerCase();
      const saved = await firstValueFrom(dataService.getSearchQueries());
      return [
        { id: null, label: '---', item: null },
        ...saved
          .filter((item) =>
            (item.title || item.query_string)
              .toLocaleLowerCase()
              .includes(search),
          )
          .map(this.convertDataToItemHandler),
      ];
    };
  }

  override convertDataToItemHandler = (
    item: SavedSearchQuery,
  ): ISelectItem<SavedSearchQuery> => ({
    id: item.id || item.hash || item.query_string,
    label: escape(item.title || item.query_string),
    item,
  });

  override convertItemToDataHandler = (option: ISelectItem<SavedSearchQuery>) =>
    option?.item;
}
