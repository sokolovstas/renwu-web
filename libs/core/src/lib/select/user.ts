import { inject } from '@angular/core';
import { ISelectItem, SelectModelBase } from '@renwu/components';
import { firstValueFrom } from 'rxjs';
import { escape } from '@renwu/utils';
import { RwDataService } from '../data/data.service';
import { User, UserStatic } from '../user/user.model';

export class SelectModelUser extends SelectModelBase<User> {
  private dataService: RwDataService = inject(RwDataService);
  private users?: Promise<User[]>;

  constructor(many?: boolean, allowNull?: boolean, limit?: number) {
    super();
    this.many = many;
    this.allowNull = allowNull;
    this.limit = limit;
  }

  filterFunction: (user: User) => boolean = () => true;

  override show(): void {
    this.users = undefined;
    super.show();
  }

  override dataHandler = async (): Promise<ISelectItem<User>[]> => {
    const request = (this.users ??= firstValueFrom(
      this.dataService.getUsers({}),
    ));
    const users = await request.catch((error) => {
      if (this.users === request) this.users = undefined;
      throw error;
    });
    return UserStatic.filterAndSort(
      (users ?? []).filter(this.filterFunction),
      this.searchString.trim(),
    ).map((user) => this.convertDataToItemHandler(user));
  };

  override convertDataToItemHandler = (data: User): ISelectItem<User> => {
    return { id: data.id, label: this.getLabel(data), item: data };
  };
  override convertItemToDataHandler = (value: ISelectItem<User>): User => {
    return value?.item;
  };

  getLabel(source: User) {
    let ret = '';
    ret += '<div>';
    if (source.type === 'external') {
      ret += '<i class="icon-team"></i>&nbsp;';
    }
    ret += escape(UserStatic.getStringValue(source));

    ret += '</div>';
    return ret;
  }
}
