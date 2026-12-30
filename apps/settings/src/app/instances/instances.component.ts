import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwCheckboxComponent,
  RwIconComponent,
  RwTextInputComponent,
  RwToastService,
} from '@renwu/components';
import {
  InstanceEdit,
  InstanceSettings,
  RwDataService,
  RwInstanceAccess,
} from '@renwu/core';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'renwu-settings-instances',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    TranslocoPipe,
    RwPageComponent,
    RwButtonComponent,
    RwCheckboxComponent,
    RwIconComponent,
    RwTextInputComponent,
  ],
  templateUrl: './instances.component.html',
  styleUrl: './instances.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstancesComponent {
  readonly access = inject(RwInstanceAccess);
  private readonly data = inject(RwDataService);
  private readonly toast = inject(RwToastService);
  private readonly i18n = inject(TranslocoService);

  readonly statuses = ['active', 'pending'] as const;
  readonly features = ['ai', 'jira'] as const;
  readonly rows = signal<InstanceSettings[]>([]);
  readonly query = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly loadError = signal(false);
  readonly saveError = signal('');
  readonly editing = signal<InstanceSettings | null>(null);
  readonly draft = signal<InstanceEdit | null>(null);
  readonly visible = computed(() => {
    const query = this.query().trim().toLowerCase();
    const id = this.access.instanceId();
    return this.rows()
      .filter(
        (row) =>
          (this.access.globalAdmin() || row.id === id) &&
          (!query ||
            row.company.toLowerCase().includes(query) ||
            row.id.toLowerCase().includes(query)),
      )
      .sort(
        (a, b) =>
          Number(b.id === id) - Number(a.id === id) ||
          a.company.localeCompare(b.company),
      );
  });
  readonly validName = computed(() => {
    const name = this.draft()?.company.trim() || '';
    const length = Array.from(name).length;
    return length >= 3 && length <= 100 && !/[\p{Cc}]/u.test(name);
  });
  readonly changed = computed(() => {
    const previous = this.editing();
    const edit = this.draft();
    return (
      !!previous &&
      !!edit &&
      (previous.company !== edit.company.trim() ||
        previous.status !== edit.status ||
        previous.features.ai !== edit.features.ai ||
        previous.features.jira !== edit.features.jira)
    );
  });

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    if (!this.access.instances() || this.loading() || this.saving()) return;
    this.cancel();
    this.loading.set(true);
    this.loadError.set(false);
    try {
      this.rows.set(await firstValueFrom(this.data.getInstances()));
    } catch {
      this.rows.set([]);
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  edit(row: InstanceSettings): void {
    if (!this.access.globalAdmin() || this.editing() || this.saving()) return;
    this.editing.set(row);
    const { company, status, features, revision } = row;
    this.draft.set({ company, status, features: { ...features }, revision });
    this.saveError.set('');
  }

  patch(fields: Partial<Omit<InstanceEdit, 'revision'>>): void {
    if (this.saving()) return;
    this.draft.update((draft) => draft && { ...draft, ...fields });
  }

  setFeature(key: 'ai' | 'jira', enabled: boolean): void {
    const current = this.draft();
    if (current)
      this.patch({ features: { ...current.features, [key]: enabled } });
  }

  cancel(): void {
    if (this.saving()) return;
    this.editing.set(null);
    this.draft.set(null);
    this.saveError.set('');
  }

  async save(): Promise<void> {
    const row = this.editing();
    const draft = this.draft();
    if (
      !this.access.globalAdmin() ||
      !row ||
      !draft ||
      this.saving() ||
      !this.validName() ||
      !this.changed() ||
      this.saveError() === 'settings.instance-conflict'
    )
      return;

    this.saving.set(true);
    this.saveError.set('');
    try {
      const saved = await firstValueFrom(
        this.data.updateInstance(row.id, {
          ...draft,
          company: draft.company.trim(),
        }),
      );
      this.rows.update((rows) =>
        rows.map((item) => (item.id === saved.id ? saved : item)),
      );
      this.query.set('');
      this.editing.set(null);
      this.draft.set(null);
      this.toast.success(
        this.i18n.translate('settings.instance-saved', { name: saved.company }),
      );
    } catch (error) {
      const status = (error as { status?: number })?.status;
      this.saveError.set(
        status === 409
          ? 'settings.instance-conflict'
          : status === 403
            ? 'settings.instance-forbidden'
            : 'settings.save-error',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
