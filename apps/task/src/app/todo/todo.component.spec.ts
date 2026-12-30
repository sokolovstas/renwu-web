import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TodoComponent } from './todo.component';
import { Issue, RwIssueService } from '@renwu/core';
import { BehaviorSubject } from 'rxjs';
import { createRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';
import { provideTranslocoStub } from '../../testing/transloco-stub';

describe('TodoComponent', () => {
  let component: TodoComponent;
  let fixture: ComponentFixture<TodoComponent>;

  let issue$: BehaviorSubject<Issue>;

  beforeEach(async () => {
    const shell = createRwIssueServiceShellMock();
    issue$ = shell.issue$;
    await TestBed.configureTestingModule({
      imports: [TodoComponent],
      providers: [
        provideTranslocoStub(),
        { provide: RwIssueService, useValue: shell.mock },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    })
      .overrideComponent(TodoComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(TodoComponent);
    component = fixture.componentInstance;
  });

  it('keeps unsent items local to their issue without affecting the form count', () => {
    issue$.next({ id: 'a' });
    component.newTodo = 'First draft';
    component.addTodo = true;
    issue$.next({ id: 'a', title: 'Updated' });
    expect(component.newTodo).toBe('First draft');
    issue$.next({ id: 'b' });
    expect(component.addTodo).toBe(false);
    expect(component.newTodo).toBe('');
    component.newTodo = ' ';
    component.add();
    expect(component.todos.length).toBe(0);
    issue$.next({ id: 'a' });
    expect(component.addTodo).toBe(true);
    expect(component.newTodo).toBe('First draft');
    component.add();
    expect(component.todos.getRawValue()).toEqual([
      { description: 'First draft', is_done: false },
    ]);
    issue$.next({ id: 'b' });
    issue$.next({ id: 'a' });
    expect(component.newTodo).toBe('');
  });
});
