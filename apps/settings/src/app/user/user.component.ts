import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import {
  RwAlertService,
  RwButtonComponent,
  RwCheckboxComponent,
  RwColorPickerComponent,
  RwSelectComponent,
  RwTextInputComponent,
  RwToastService,
} from '@renwu/components';
import {
  AppLangs,
  AvatarComponent,
  TeamPlanningComponent,
  AvatarEditorComponent,
  CheckUserValidator,
  HolidayCalendar,
  ProfileSettingsModel,
  RW_CORE_SETTINGS,
  RwDataService,
  RwInstanceAccess,
  RwUserService,
  RwSettingsService,
  StateService,
  User,
  UserStatus,
  UserType,
} from '@renwu/core';
import { copyToClipboard } from '@renwu/utils';
import {
  filter,
  firstValueFrom,
  map,
  merge,
  of,
  shareReplay,
  startWith,
  switchMap,
  tap,
} from 'rxjs';

@Component({
  selector: 'renwu-settings-user',
  standalone: true,
  imports: [
    TeamPlanningComponent,
    RwButtonComponent,
    RwTextInputComponent,
    RwCheckboxComponent,
    RwSelectComponent,
    RwColorPickerComponent,
    AvatarComponent,
    AvatarEditorComponent,
    AsyncPipe,
    RwPageComponent,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  templateUrl: './user.component.html',
  styleUrl: './user.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserComponent {
  private checkUser = inject(CheckUserValidator);

  UserStatus = UserStatus;
  userService = inject(RwUserService);

  /** Hour keys "0".."23" for work_hours toggles. */
  readonly workHourKeys = Array.from({ length: 24 }, (_, hour) => String(hour));

  @ViewChild(AvatarEditorComponent)
  avatarEditor?: AvatarEditorComponent;
  toastService = inject(RwToastService);
  stateService = inject(StateService);
  dataService = inject(RwDataService);
  readonly access = inject(RwInstanceAccess);
  transloco = inject(TranslocoService);
  coreSettings = inject(RW_CORE_SETTINGS);
  private readonly alert = inject(RwAlertService);
  private readonly settings = inject(RwSettingsService);
  readonly saving = signal(false);
  readonly jiraFailed = signal(false);
  readonly error = signal('');
  currentUser: User;
  userForm = new FormGroup(
    {
      id: new FormControl(''),
      username: new FormControl('', {
        validators: [Validators.required, Validators.minLength(2)],
      }),
      email: new FormControl('', {
        validators: [Validators.minLength(2), Validators.email],
      }),
      jira_email: new FormControl('', { nonNullable: true }),
      full_name: new FormControl('', {
        validators: [Validators.minLength(2)],
      }),
      phone: new FormControl(''),
      initials_text: new FormControl(''),
      initials_color: new FormControl(''),
      holidays: new FormControl<HolidayCalendar>(null),
      type: new FormControl<UserType>(UserType.INTERNAL),
      status: new FormControl<UserStatus>({
        value: UserStatus.ACTIVE,
        disabled: true,
      }),
      is_admin: new FormControl<boolean>(false),
      work_hours: new FormGroup(
        Object.fromEntries(
          this.workHourKeys.map((hour) => [
            hour,
            new FormControl(false, { nonNullable: true }),
          ]),
        ),
      ),
      settings: new FormGroup({
        time_zone_name: new FormControl(''),
        profile: new FormGroup({
          language: new FormControl<ProfileSettingsModel['language']>(
            AppLangs.EN,
          ),
        }),
      }),
    },
    {
      asyncValidators: [this.checkUser.validate.bind(this.checkUser)],
    },
  );
  readonly validationStatus = toSignal(this.userForm.statusChanges, {
    initialValue: this.userForm.status,
  });
  initialsText = toSignal(
    this.userForm.controls.initials_text.valueChanges.pipe(
      startWith(this.userForm.controls.initials_text.value),
    ),
    { initialValue: '' },
  );

  initialsColor = toSignal(
    this.userForm.controls.initials_color.valueChanges.pipe(
      startWith(this.userForm.controls.initials_color.value),
    ),
    { initialValue: '' },
  );

  private sourceUser = inject(ActivatedRoute).paramMap.pipe(
    map((p) => p.get('id')),
    switchMap((id) => this.dataService.getUser(id)),
    tap((user) => {
      this.error.set('');
      this.userForm.reset({}, { emitEvent: false });
      this.applyUser(user);
      void this.loadJiraEmail(user.id);
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  editedUser = this.sourceUser.pipe(
    switchMap(() =>
      merge(of(null), this.userForm.valueChanges).pipe(
        map(() => {
          const {
            username,
            full_name,
            initials_color,
            initials_text,
            type,
            status,
          } = this.userForm.getRawValue();
          return {
            ...this.currentUser,
            username,
            full_name,
            initials_color,
            initials_text,
            type,
            status,
          };
        }),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  async saveUser() {
    const userId = this.currentUser?.id;
    if (
      !userId ||
      this.saving() ||
      this.currentUser.status === UserStatus.DELETED
    )
      return;
    this.saving.set(true);
    this.error.set('');
    let saved = false;
    try {
      if (this.userForm.pending) {
        await firstValueFrom(
          this.userForm.statusChanges.pipe(
            filter((status) => status !== 'PENDING'),
          ),
        );
      }
      if (this.userForm.invalid || this.currentUser.id !== userId) return;
      const { jira_email, settings, ...fields } = this.userForm.getRawValue();
      const hours = this.serializeWorkHours();
      const updateEmail = this.access.jira() && this.userForm.controls.jira_email.dirty;
      await this.avatarEditor?.applyDraft();
      const latest = await firstValueFrom(this.dataService.getUser(userId));
      if (latest?.id !== userId) throw new Error('User changed while editing');
      const updated = await firstValueFrom(
        this.userService.saveUser(userId, {
          ...latest,
          ...fields,
          status: latest.status,
          work_hours: hours,
          settings: {
            ...latest.settings,
            time_zone_name: settings.time_zone_name,
            profile: {
              ...latest.settings.profile,
              language: settings.profile.language,
            },
          },
        }),
      );
      saved = true;
      if (this.currentUser.id === userId) this.currentUser = updated;
      if (updated.id === this.userService.getId()) {
        this.settings.applySettings(updated.settings);
        this.stateService.setFromProfile(updated.settings.profile);
        this.transloco.setActiveLang(updated.settings.profile.language);
      }
      // An unavailable Jira integration must never erase an existing mapping.
      if (updateEmail) {
        await firstValueFrom(
          this.dataService.jiraSaveUserEmail(userId, {
            jira_email: jira_email.trim(),
          }),
        );
      }
      if (this.currentUser.id === userId) this.userForm.markAsPristine();
      this.toastService.success(
        this.transloco.translate('settings.user-saved'),
      );
    } catch {
      this.error.set(
        saved ? 'settings.jira-save-error' : 'settings.save-error',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async loadJiraEmail(userId: string): Promise<void> {
    if (!this.access.jira()) return;
    if (!userId) return;
    const control = this.userForm.controls.jira_email;
    control.disable({ emitEvent: false, onlySelf: true });
    this.jiraFailed.set(false);
    try {
      const link = await firstValueFrom(
        this.dataService.jiraGetUserEmail(userId),
      );
      if (this.currentUser.id !== userId) return;
      control.setValue(link?.jira_email || '', { emitEvent: false });
      control.enable({ emitEvent: false, onlySelf: true });
    } catch {
      if (this.currentUser.id === userId) this.jiraFailed.set(true);
    }
  }

  async deleteUser() {
    const user = this.currentUser;
    if (!user || this.saving()) return;
    const reply = await firstValueFrom(
      this.alert.confirm(
        this.transloco.translate('settings.delete-user'),
        this.transloco.translate('settings.delete-confirm', {
          name: user.full_name || user.username,
        }),
        true,
        this.transloco.translate('settings.delete'),
        this.transloco.translate('settings.cancel'),
        true,
        true,
      ),
      { defaultValue: null },
    );
    if (reply?.affirmative && this.currentUser.id === user.id)
      await this.updateStatus(true);
  }
  private async updateStatus(remove: boolean) {
    const id = this.currentUser?.id;
    if (!id || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await firstValueFrom(
        remove
          ? this.userService.deleteUser(id)
          : this.dataService.restoreUser(id),
      );
      const updated = await firstValueFrom(this.userService.updateUser(id));
      if (this.currentUser.id === id) this.applyUser(updated);
      this.toastService.success(
        this.transloco.translate(
          remove ? 'settings.user-deleted' : 'settings.user-restored',
        ),
      );
    } catch {
      this.error.set('settings.save-error');
    } finally {
      this.saving.set(false);
    }
  }
  async copyInviteLink() {
    try {
      const token = await firstValueFrom(
        this.dataService.getInviteToken(this.currentUser.id),
      );
      if (
        token?.invite_token &&
        copyToClipboard(
          `${this.coreSettings.siteInviteUrl}/?token=${token.invite_token}`,
        )
      ) {
        this.toastService.success(
          this.transloco.translate('settings.invite-link-copied'),
        );
        return;
      }
    } catch {
      // The invitation endpoint may complete without a value.
    }
    this.toastService.error(this.transloco.translate('settings.invite-error'));
  }
  restore() {
    return this.updateStatus(false);
  }

  toggleWorkHour(hour: string): void {
    const control = this.userForm.controls.work_hours.get(hour);
    if (!control) {
      return;
    }
    control.setValue(!control.value);
    control.markAsDirty();
  }

  private applyUser(user: User): void {
    const { work_hours, ...rest } = user;
    this.currentUser = user;
    this.userForm.patchValue(rest);
    this.patchWorkHours(work_hours);
    this.userForm.markAsPristine();
  }

  private patchWorkHours(workHours?: User['work_hours']): void {
    const patch: Record<string, boolean> = {};
    for (const hour of this.workHourKeys) {
      patch[hour] = !!workHours?.[hour];
    }
    this.userForm.controls.work_hours.patchValue(patch);
  }

  private serializeWorkHours(): User['work_hours'] {
    const result: NonNullable<User['work_hours']> = {};
    const value = this.userForm.controls.work_hours.getRawValue() as Record<
      string,
      boolean
    >;
    for (const [hour, enabled] of Object.entries(value)) {
      if (enabled) {
        result[hour] = {};
      }
    }
    return result;
  }
}
