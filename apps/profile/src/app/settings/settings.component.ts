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
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import {
  AppDateFormat,
  RwButtonComponent,
  RwCheckboxComponent,
  RwColorPickerComponent,
  RwSelectComponent,
  RwTextInputComponent,
} from '@renwu/components';
import {
  AppLangs,
  AppThemes,
  AvatarEditorComponent,
  ProfileSettingsModel,
} from '@renwu/core';
import { firstValueFrom, startWith, tap } from 'rxjs';
import { ProfileUserService } from '../profile-user.service';

@Component({
  selector: 'renwu-profile-settings',
  standalone: true,
  imports: [
    RwColorPickerComponent,
    AvatarEditorComponent,
    RwSelectComponent,
    RwTextInputComponent,
    RwCheckboxComponent,
    RwButtonComponent,
    ReactiveFormsModule,
    RwPageComponent,
    AsyncPipe,
    TranslocoPipe,
  ],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  userService = inject(ProfileUserService);
  readonly saving = signal(false);
  readonly error = signal(false);

  @ViewChild(AvatarEditorComponent)
  avatarEditor?: AvatarEditorComponent;

  private fb = inject(NonNullableFormBuilder);
  userForm = this.fb.group({
    id: this.fb.control(''),
    full_name: this.fb.control('', {
      validators: [Validators.minLength(2)],
    }),
    phone: this.fb.control(''),
    initials_text: this.fb.control(''),
    initials_color: this.fb.control(''),
    settings: this.fb.group({
      time_zone_name: this.fb.control(''),
      profile: this.fb.group({
        language: this.fb.control<ProfileSettingsModel['language']>(
          AppLangs.EN,
        ),
        formats: this.fb.control<ProfileSettingsModel['formats']>(
          AppDateFormat.EN_US,
        ),
        relative_dates: this.fb.control(true),
        theme: this.fb.control<ProfileSettingsModel['theme']>(AppThemes.AUTO),
        send_with_modifier_key: this.fb.control(false),
      }),
    }),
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

  readonly currentUser = this.userService.currentUser.pipe(
    tap((user) => {
      if (!user) return;
      if (user.id !== this.userForm.controls.id.value) {
        this.userForm.reset();
        this.error.set(false);
      }
      if (!this.userForm.dirty) this.userForm.patchValue(user);
    }),
  );

  async saveUser() {
    const edit = this.userForm.getRawValue();
    if (this.saving() || !edit.id || this.userForm.invalid) return;
    this.saving.set(true);
    this.error.set(false);
    try {
      await this.avatarEditor?.applyDraft();
      const updated = await firstValueFrom(this.userService.saveUser(edit));
      if (this.userForm.controls.id.value === updated.id) {
        this.userForm.patchValue(updated);
        this.userForm.markAsPristine();
      }
    } catch {
      this.error.set(true);
    } finally {
      this.saving.set(false);
    }
  }
}
