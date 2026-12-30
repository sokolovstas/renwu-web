import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwTextInputComponent,
  RwToastService,
} from '@renwu/components';
import { JiraAuthMode, JiraUserCredentials, RwDataService } from '@renwu/core';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'renwu-profile-jira',
  standalone: true,
  imports: [
    RwPageComponent,
    ReactiveFormsModule,
    RwTextInputComponent,
    RwButtonComponent,
    TranslocoPipe,
  ],
  templateUrl: './jira.component.html',
  styleUrl: './jira.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JiraComponent {
  private dataService = inject(RwDataService);
  private toastService = inject(RwToastService);
  private transloco = inject(TranslocoService);

  readonly authModes: { value: JiraAuthMode; labelKey: string }[] = [
    { value: 'pat', labelKey: 'profile.jira-auth-pat' },
    { value: 'basic', labelKey: 'profile.jira-auth-basic' },
  ];

  readonly busy = signal(false);
  readonly loaded = signal(false);
  readonly error = signal('');
  configured = signal(false);

  form = new FormGroup({
    auth_mode: new FormControl<JiraAuthMode>('pat', { nonNullable: true }),
    rest_api_user: new FormControl('', { nonNullable: true }),
    rest_api_password: new FormControl('', { nonNullable: true }),
    jira_email: new FormControl('', { nonNullable: true }),
  });

  constructor() {
    void this.load();
  }

  get canSubmit() {
    const fields = this.form.controls;
    return (
      this.loaded() &&
      !this.busy() &&
      (this.configured() || !!fields.rest_api_password.value.trim()) &&
      (fields.auth_mode.value !== 'basic' ||
        !!fields.rest_api_user.value.trim())
    );
  }

  selectMode(mode: JiraAuthMode) {
    if (this.busy() || mode === this.form.controls.auth_mode.value) return;
    this.form.controls.auth_mode.setValue(mode);
    this.form.markAsDirty();
  }

  private apply(cred: JiraUserCredentials): void {
    const mode = (cred.auth_mode || '').toLowerCase();
    this.form.patchValue({
      auth_mode: mode === 'basic' ? 'basic' : 'pat',
      rest_api_user: cred.rest_api_user || '',
      rest_api_password: '',
      jira_email: cred.jira_email || '',
    });
    this.configured.set(!!cred.configured);
    this.form.markAsPristine();
  }

  async load(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      this.apply(
        await firstValueFrom(this.dataService.jiraLoadMyCredentials()),
      );
      this.loaded.set(true);
    } catch {
      this.error.set('profile.jira-load-error');
    } finally {
      this.busy.set(false);
    }
  }

  async submit(test: boolean): Promise<void> {
    if (!this.canSubmit || (!test && !this.form.dirty)) return;
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.form.dirty) {
        const saved = await firstValueFrom(
          this.dataService.jiraSaveMyCredentials(this.form.getRawValue()),
        );
        this.apply(saved);
        this.toastService.success(
          this.transloco.translate('profile.jira-token-saved'),
        );
      }
      if (test) {
        const result = await firstValueFrom(
          this.dataService.jiraTestConnection(),
        );
        if (!result) {
          this.error.set('profile.jira-test-error');
          return;
        }
        this.toastService.success(
          this.transloco.translate('profile.jira-test-ok'),
        );
      }
    } catch {
      this.error.set(
        this.form.dirty ? 'profile.save-error' : 'profile.jira-test-error',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
