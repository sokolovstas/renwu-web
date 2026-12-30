import { ChangeDetectorRef, Component, ViewChild, inject } from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, map } from 'rxjs';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwCheckboxComponent,
  RwIconComponent,
  RwSortTableDirective,
  RwSortTableRowDirective,
  RwSortTableRowHandlerDirective,
  RwTextAreaComponent,
  SortCompletedEvent,
} from '@renwu/components';
import { RwIssueService } from '@renwu/core';

@Component({
  selector: 'renwu-task-todo',
  standalone: true,
  imports: [
    RwTextAreaComponent,
    TranslocoPipe,
    ReactiveFormsModule,
    FormsModule,
    RwSortTableDirective,
    RwButtonComponent,
    RwCheckboxComponent,
    RwIconComponent,
    RwSortTableRowDirective,
    RwSortTableRowHandlerDirective,
  ],
  templateUrl: './todo.component.html',
  styleUrl: './todo.component.scss',
})
export class TodoComponent {
  issueService = inject(RwIssueService);
  cd = inject(ChangeDetectorRef);

  issueForm = this.issueService.issueForm;
  todos = this.issueService.issueForm.controls.todos;
  fb = new FormBuilder();
  newTodo = '';
  addTodo = false;

  @ViewChild('newTodoInput', { static: false })
  newTodoInput: RwTextAreaComponent;

  // The task outlet can reuse this panel for a different issue. Keep only unsent
  // text in memory, scoped to this instance, never in the issue form or storage.
  private readonly drafts = new Map<string, string>();
  private currentId?: string;

  constructor() {
    this.issueService.issue
      .pipe(
        map((issue) => issue?.id),
        distinctUntilChanged(),
        takeUntilDestroyed(),
      )
      .subscribe((id) => {
        if (this.currentId && this.currentId !== 'new' && this.newTodo.trim()) {
          this.drafts.set(this.currentId, this.newTodo);
        }
        this.currentId = id;
        this.newTodo = this.drafts.get(id) ?? '';
        this.drafts.delete(id);
        this.addTodo = !!this.newTodo;
        this.cd.markForCheck();
      });
  }

  add() {
    if (!this.newTodo.trim()) return;
    const g = this.fb.group({
      is_done: this.fb.control<boolean>(false),
      description: this.fb.control(this.newTodo),
    });
    this.todos.push(g);
    this.newTodo = '';
    this.cd.detectChanges();
  }
  openAdd() {
    this.addTodo = true;
    this.cd.detectChanges();
    this.newTodoInput.setFocus();
  }
  remove(index: number) {
    this.todos.removeAt(index);
  }
  sortCompleted(event: SortCompletedEvent) {
    const old = this.todos.at(event.oldIndex);
    this.todos.removeAt(event.oldIndex);
    this.todos.insert(event.newIndex, old);
  }
}
