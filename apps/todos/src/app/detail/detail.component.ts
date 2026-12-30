import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  afterNextRender,
  Injector,
  DestroyRef,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwCheckboxComponent,
  RwTextInputComponent,
} from '@renwu/components';
import { IssueTodo, RwUserService } from '@renwu/core';

@Component({
  selector: 'renwu-todos-detail',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoPipe,
    RwButtonComponent,
    RwCheckboxComponent,
    RwTextInputComponent,
  ],
  templateUrl: './detail.component.html',
  styleUrl: './detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DetailComponent {
  private readonly users = inject(RwUserService);
  protected readonly state = this.users.personalTodoState;
  protected readonly saving = computed(() => this.state() === 'saving');
  protected readonly todos = toSignal(this.users.todos, { requireSync: true });
  protected readonly doneCount = computed(
    () => this.todos().filter((t) => t.is_done).length,
  );
  protected readonly groups = computed(() => {
    const rows = this.todos().map((todo, index) => ({ todo, index }));
    return [
      { id: 'active', rows: rows.filter((row) => !row.todo.is_done) },
      { id: 'done', rows: rows.filter((row) => row.todo.is_done) },
    ];
  });

  protected readonly draft = signal('');
  protected readonly editing = signal<number | null>(null);
  protected readonly confirming = signal<number | null>(null);
  protected readonly editText = signal('');
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly editor = viewChild<RwTextInputComponent>('editor');
  protected readonly pendingCheck = signal<{
    index: number;
    done: boolean;
  } | null>(null);
  private readonly draftInput = viewChild<RwTextInputComponent>('draftInput');

  constructor() {
    this.reload();
  }

  protected reload(): void {
    this.users.updatePersonalTodos();
  }

  protected add(): void {
    const description = this.draft().trim();
    if (!description || this.saving()) return;
    this.pendingCheck.set(null);
    const next = [...this.todos(), { description, is_done: false }];
    this.users.savePersonalTodos(next, () => {
      if (this.destroyRef.destroyed) return;
      this.draft.set('');
      afterNextRender(() => this.draftInput()?.setFocus(), {
        injector: this.injector,
      });
    });
  }

  protected edit(index: number): void {
    this.confirming.set(null);
    this.editText.set(this.todos()[index].description);
    this.editing.set(index);
    afterNextRender(() => this.editor()?.setFocus(), {
      injector: this.injector,
    });
  }

  protected update(index: number, patch: Partial<IssueTodo>): void {
    if (
      this.saving() ||
      (patch.description !== undefined && !patch.description.trim())
    )
      return;
    if (patch.is_done !== undefined)
      this.pendingCheck.set({ index, done: patch.is_done });
    else this.pendingCheck.set(null);
    const next = this.todos().map((item, i) =>
      i === index ? { ...item, ...patch } : item,
    );
    this.users.savePersonalTodos(next, () => {
      if (this.editing() === index) this.editing.set(null);
    });
  }

  protected remove(index: number): void {
    if (this.saving() || this.confirming() !== index) return;
    this.pendingCheck.set(null);
    this.users.savePersonalTodos(
      this.todos().filter((_, i) => i !== index),
      () => {
        if (this.destroyRef.destroyed) return;
        this.confirming.set(null);
        afterNextRender(() => this.draftInput()?.setFocus(), {
          injector: this.injector,
        });
      },
    );
  }
}
