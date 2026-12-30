import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  Injector,
  signal,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormArray,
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
  RwIconComponent,
  RwSortTableDirective,
  RwSortTableRowDirective,
  RwSortTableRowHandlerDirective,
  RwTextInputComponent,
  RwToastService,
} from '@renwu/components';
import { RwDataService, Status } from '@renwu/core';
import {
  catchError,
  distinctUntilChanged,
  firstValueFrom,
  map,
  of,
  startWith,
  Subject,
  switchMap,
  throwIfEmpty,
} from 'rxjs';

type Entry = Partial<Status> & { description?: string; type?: string };
const statusFlags = [
  { field: 'closed', label: 'closed' },
  { field: 'log_time', label: 'log-time' },
  { field: 'completed', label: 'completed' },
  { field: 'in_progress', label: 'in-progress' },
  { field: 'rebot', label: 'rebot' },
] as const;
const defaultFlag = { field: 'default', label: 'default' } as const;

function entryForm(item: Entry) {
  return new FormGroup({
    id: new FormControl(item.id || '', { nonNullable: true }),
    label: new FormControl(item.label || '', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    color: new FormControl(item.color || '', { nonNullable: true }),
    symbol: new FormControl(item.symbol || '', { nonNullable: true }),
    default: new FormControl(!!item.default, { nonNullable: true }),
    closed: new FormControl(!!item.closed, { nonNullable: true }),
    completed: new FormControl(!!item.completed, { nonNullable: true }),
    log_time: new FormControl(!!item.log_time, { nonNullable: true }),
    in_progress: new FormControl(!!item.in_progress, { nonNullable: true }),
    rebot: new FormControl(!!item.rebot, { nonNullable: true }),
  });
}

type Row = ReturnType<typeof entryForm>;

@Component({
  selector: 'renwu-settings-dictionary',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RwTextInputComponent,
    RwPageComponent,
    RwIconComponent,
    RwCheckboxComponent,
    RwColorPickerComponent,
    RwSortTableRowHandlerDirective,
    RwSortTableRowDirective,
    RwSortTableDirective,
    RwButtonComponent,
    TranslocoPipe,
  ],
  templateUrl: './dictionary.component.html',
  styleUrl: './dictionary.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DictionaryComponent {
  private readonly injector = inject(Injector);
  private readonly destroyed = inject(DestroyRef);
  private readonly toast = inject(RwToastService);
  private readonly alert = inject(RwAlertService);
  private readonly data = inject(RwDataService);
  private readonly i18n = inject(TranslocoService);
  private readonly labels = viewChildren<RwTextInputComponent>('labelInput');
  private readonly original = new WeakMap<Row, Entry>();
  private generation = 0;

  readonly name = signal('');
  readonly rows = new FormArray<Row>([]);
  readonly state = signal<'loading' | 'failed' | 'ready' | 'saving'>('loading');
  readonly retry = new Subject<void>();
  readonly saveFailed = signal(false);
  readonly hints = statusFlags;
  readonly flags = [...statusFlags, defaultFlag];

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(
        map((params) => params.get('name') || ''),
        distinctUntilChanged(),
        switchMap((name) =>
          this.retry.pipe(
            startWith(undefined),
            map(() => name),
          ),
        ),
        switchMap((name) => {
          this.generation++;
          this.name.set(name);
          this.state.set('loading');
          this.saveFailed.set(false);
          if (!['type', 'priority', 'resolution', 'status'].includes(name))
            return of(null);
          return this.data.getDictionary<Entry>('dictionary/' + name).pipe(
            throwIfEmpty(),
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((items) => {
        if (!Array.isArray(items)) {
          this.state.set('failed');
          return;
        }
        this.loadRows(items);
      });
  }

  private loadRows(items: Entry[]): void {
    this.rows.clear();
    for (const item of items) {
      const row = entryForm(item);
      this.original.set(row, item);
      this.rows.push(row);
    }
    this.rows.markAsPristine();
    this.rows.markAsUntouched();
    this.state.set('ready');
  }

  addItem(): void {
    if (this.state() !== 'ready') return;
    this.rows.push(entryForm({ color: '#3177b9' }));
    this.rows.markAsDirty();
    afterNextRender(() => this.labels().at(-1)?.setFocus(), {
      injector: this.injector,
    });
  }

  move(from: number, to: number): void {
    if (
      this.state() !== 'ready' ||
      from === to ||
      from < 0 ||
      to < 0 ||
      from >= this.rows.length ||
      to >= this.rows.length
    )
      return;
    const row = this.rows.at(from);
    this.rows.removeAt(from);
    this.rows.insert(to, row);
    this.rows.markAsDirty();
  }

  async remove(row: Row): Promise<void> {
    if (this.state() !== 'ready') return;
    const name = row.controls.label.value;
    if (row.controls.id.value) {
      const t = (key: string) => this.i18n.translate('settings.' + key);
      const reply = await firstValueFrom(
        this.alert.confirm(
          t('delete-entry'),
          this.i18n.translate('settings.remove-entry', { name }),
          true,
          t('delete'),
          t('cancel'),
          true,
          true,
        ),
        { defaultValue: null },
      );
      if (!reply?.affirmative) return;
    }
    const index = this.rows.controls.indexOf(row);
    if (index === -1 || this.destroyed.destroyed || this.state() !== 'ready')
      return;
    this.rows.removeAt(index);
    this.rows.markAsDirty();
  }

  private serialize(row: Row, sort: number): Entry {
    const {
      id,
      label,
      color,
      symbol,
      default: isDefault,
      ...flags
    } = row.getRawValue();
    // The API replaces the dictionary. Preserve metadata not edited by this form.
    return {
      ...this.original.get(row),
      id,
      sort,
      label: label.trim(),
      color,
      symbol,
      default: isDefault,
      ...(this.name() === 'status' ? flags : {}),
    };
  }

  async save(): Promise<void> {
    if (this.state() !== 'ready' || this.rows.pristine) return;
    if (this.rows.invalid) {
      this.rows.markAllAsTouched();
      this.labels()[this.rows.controls.findIndex((r) => r.invalid)]?.setFocus();
      return;
    }
    const generation = this.generation;
    const name = this.name();
    const items = this.rows.controls.map((row, index) =>
      this.serialize(row, index),
    );
    this.state.set('saving');
    this.saveFailed.set(false);
    try {
      const saved = await firstValueFrom(
        this.data.saveDictionary('dictionary/' + name, items),
      );
      if (generation !== this.generation || this.destroyed.destroyed) return;
      if (
        !Array.isArray(saved) ||
        saved.length !== items.length ||
        saved.some((item) => !item.id)
      )
        throw new Error('Invalid dictionary response');
      this.loadRows(saved);
      this.toast.success(
        this.i18n.translate('settings.saved-%name%', {
          name: this.i18n.translate('settings.dictionary-' + name),
        }),
      );
    } catch {
      if (generation !== this.generation || this.destroyed.destroyed) return;
      this.state.set('ready');
      this.saveFailed.set(true);
    }
  }
}
