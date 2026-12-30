import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  RwDirectoryComponent,
  RwDirectoryItem,
  RwPageComponent,
} from '@renwu/app-ui';
import { RwButtonComponent, RwModalService } from '@renwu/components';
import { RwUserService, UserStatus } from '@renwu/core';
import { combineLatest, map } from 'rxjs';
import { AddUserComponent } from '../add-user/add-user.component';

@Component({
  selector: 'renwu-settings-users',
  standalone: true,
  imports: [
    RwButtonComponent,
    AsyncPipe,
    RwDirectoryComponent,
    RwPageComponent,
    TranslocoPipe,
  ],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UsersComponent {
  private readonly modalService = inject(RwModalService);
  private readonly i18n = inject(TranslocoService);

  readonly users = combineLatest([
    inject(RwUserService).userList,
    this.i18n.langChanges$,
  ]).pipe(
    map(([list]) =>
      list.map(
        (user): RwDirectoryItem => ({
          id: user.id,
          user,
          title: user.full_name || user.username || user.email || user.id,
          detail: [
            user.username && user.full_name ? '@' + user.username : '',
            user.email,
            user.phone,
          ]
            .filter(Boolean)
            .join(' · '),
          meta: user.type
            ? this.i18n.translate('core.user-type-' + user.type)
            : '',
          keywords: [user.id, user.username, user.status, user.type].join(' '),
          badge: user.status
            ? {
                labelKey: 'core.user-status-' + user.status,
                tone:
                  user.status === UserStatus.ACTIVE
                    ? 'positive'
                    : user.status === UserStatus.DELETED
                      ? 'muted'
                      : 'accent',
              }
            : undefined,
        }),
      ),
    ),
  );

  addUser() {
    this.modalService.add(AddUserComponent, { user: {} });
  }
}
