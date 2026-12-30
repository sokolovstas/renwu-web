import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { RwToastService } from '@renwu/components';
import {
  ProfileSettingsModel,
  RwDataService,
  RwSettingsService,
  RwUserService,
  StateService,
  User,
} from '@renwu/core';
import { filterFalsy } from '@renwu/utils';
import { BehaviorSubject, filter, map, switchMap, tap } from 'rxjs';

type ProfileEdit = Pick<
  User,
  'full_name' | 'phone' | 'initials_color' | 'initials_text'
> & {
  id: string;
  settings: {
    time_zone_name: string;
    profile: Pick<
      ProfileSettingsModel,
      | 'language'
      | 'theme'
      | 'formats'
      | 'relative_dates'
      | 'send_with_modifier_key'
    >;
  };
};

@Injectable()
export class ProfileUserService {
  private dataService = inject(RwDataService);
  private userService = inject(RwUserService);
  private toastService = inject(RwToastService);
  private settings = inject(RwSettingsService);
  private stateService = inject(StateService);

  destroy = inject(DestroyRef);
  currentUserKey = new BehaviorSubject<string>('');
  currentUser = new BehaviorSubject<User>(null);
  transloco = inject(TranslocoService);
  constructor() {
    this.currentUserKey
      .pipe(
        filterFalsy(),
        switchMap((k) =>
          k === 'me'
            ? this.userService.currentUser
            : this.dataService.getUserByUsername(k),
        ),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe(this.currentUser);
  }

  saveUser(edit: ProfileEdit) {
    const own = edit.id === this.userService.currentUser.value?.id;
    // PUT replaces the whole user. Read the latest record after any avatar upload.
    const latest = own
      ? this.dataService.getCurrentUser().pipe(map((result) => result.user))
      : this.dataService.getUser(edit.id);
    return latest.pipe(
      filter((user) => !!user?.id && user.id === edit.id),
      switchMap((user) =>
        this.userService.saveUser(user.id, {
          ...user,
          ...edit,
          settings: {
            ...user.settings,
            time_zone_name: edit.settings.time_zone_name,
            profile: { ...user.settings.profile, ...edit.settings.profile },
          },
        }),
      ),
      tap((updated) => {
        if (own && updated.id === this.userService.currentUser.value?.id) {
          this.settings.applySettings(updated.settings);
          this.stateService.setFromProfile(updated.settings.profile);
          this.transloco.setActiveLang(updated.settings.profile.language);
        }
        if (
          this.currentUser.value?.id === updated.id &&
          this.currentUser.value !== updated
        ) {
          this.currentUser.next(updated);
        }
        this.toastService.success(
          this.transloco.translate('profile.profile-saved'),
        );
      }),
    );
  }
}
