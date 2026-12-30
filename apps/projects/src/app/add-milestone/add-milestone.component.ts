import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewChild,
  inject,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  RwAlertService,
  RwButtonComponent,
  RwDatePickerComponent,
  RwModalBodyDirective,
  RwModalComponent,
  RwModalFooterDirective,
  RwModalHeaderDirective,
  RwModalService,
  RwSelectComponent,
  RwTextAreaComponent,
  RwTextInputComponent,
  RwToastService,
} from '@renwu/components';
import { ContainerD, Milestone, RwDataService } from '@renwu/core';
import { filter, finalize, of, switchMap, throwIfEmpty } from 'rxjs';

import { dateValue } from '../milestone-date';

@Component({
  selector: 'renwu-projects-add-milestone',
  standalone: true,
  imports: [
    RwModalComponent,
    RwModalHeaderDirective,
    RwModalBodyDirective,
    RwModalFooterDirective,
    RwButtonComponent,
    RwTextInputComponent,
    RwSelectComponent,
    RwTextAreaComponent,
    RwDatePickerComponent,
    ReactiveFormsModule,
    TranslocoPipe,
  ],
  templateUrl: './add-milestone.component.html',
  styleUrl: './add-milestone.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddMilestoneComponent {
  @ViewChild(RwModalComponent) private modal: RwModalComponent;
  private readonly modalService = inject(RwModalService);
  private readonly alerts = inject(RwAlertService);
  private readonly data = inject(RwDataService);
  private readonly toast = inject(RwToastService);
  private readonly i18n = inject(TranslocoService);
  private readonly destroy = inject(DestroyRef);
  private original: Partial<Milestone> = {};
  readonly changed = output<void>();
  readonly pending = signal<'archive' | 'save' | null>(null);
  readonly error = signal('');
  readonly form = new FormGroup({
    title: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        (control) =>
          control.value?.trim().length >= 2 ? null : { short: true },
      ],
    }),
    date: new FormControl<string | Date | null>(null),
    container: new FormControl<ContainerD>(null, {
      validators: [Validators.required],
    }),
    key: new FormControl('', { nonNullable: true }),
    description: new FormControl('', { nonNullable: true }),
    labels: new FormControl<string[]>([], { nonNullable: true }),
  });

  set milestone(item: Partial<Milestone>) {
    this.original = { ...item };
    this.form.reset({
      title: item.title || '',
      container: item.container,
      key: item.key || '',
      description: item.description || '',
      labels: [...(item.labels ?? [])],
      date: dateValue(item.date),
    });
  }
  get existing() {
    return !!this.original.id;
  }
  get archived() {
    return !!this.original.archived;
  }

  save(): void {
    if (this.pending()) return;
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    if (this.form.invalid || !value.container?.id) return;
    const { id, key, title } = value.container;
    // PUT replaces the complete milestone. Preserve the forecast, ordering and server fields.
    const item: Milestone = {
      id: '',
      sort: Number.MAX_SAFE_INTEGER,
      archived: false,
      ...this.original,
      ...value,
      container: { id, key, title },
      title: value.title.trim(),
      key: value.key?.trim() || '',
      date: value.date instanceof Date ? value.date.toISOString() : value.date,
    };
    this.pending.set('save');
    this.error.set('');
    const save = this.existing
      ? this.data.saveMilestone(item.id, item)
      : this.data.addMilestone(id, item);
    save
      .pipe(
        filter((result) => !!result?.id),
        throwIfEmpty(),
        takeUntilDestroyed(this.destroy),
        finalize(() => this.pending.set(null)),
      )
      .subscribe({
        next: () => {
          this.toast.success(
            this.i18n.translate(
              this.existing
                ? 'projects.milestone-updated'
                : 'projects.milestone-created',
            ),
          );
          this.changed.emit();
          this.modalService.close(this.modal);
        },
        error: () => this.error.set('projects.milestone-save-failed'),
      });
  }

  toggleArchive(): void {
    if (!this.existing || this.pending()) return;
    const { id, title } = this.original;
    const archive = !this.archived;
    this.pending.set('archive');
    this.error.set('');
    const active = archive ? this.data.getMilestoneActiveList(id) : of([]);
    active
      .pipe(
        filter(Array.isArray),
        throwIfEmpty(),
        switchMap((issues) =>
          this.alerts.confirm(
            this.i18n.translate(
              archive
                ? 'projects.archive-question'
                : 'projects.unarchive-question',
              { title },
            ),
            [
              issues.length
                ? this.i18n.translate('projects.archive-count', {
                    count: issues.length,
                  })
                : '',
              this.i18n.translate(
                archive
                  ? 'projects.archive-description'
                  : 'projects.unarchive-description',
              ),
            ]
              .filter(Boolean)
              .join(' '),
            archive,
            this.i18n.translate(
              archive ? 'projects.archive' : 'projects.unarchive',
            ),
            this.i18n.translate('components.cancel'),
            true,
            true,
          ),
        ),
        filter((answer) => !!answer?.affirmative),
        switchMap(() =>
          (archive
            ? this.data.archiveMilestone(id)
            : this.data.unarchiveMilestone(id)
          ).pipe(filter(Boolean), throwIfEmpty()),
        ),
        takeUntilDestroyed(this.destroy),
        finalize(() => this.pending.set(null)),
      )
      .subscribe({
        next: () => {
          this.original = { ...this.original, archived: archive };
          this.toast.success(
            this.i18n.translate(
              archive
                ? 'projects.milstone-archived'
                : 'projects.milstone-unarchived',
            ),
          );
          this.changed.emit();
        },
        error: () => this.error.set('projects.milestone-archive-failed'),
      });
  }
}
