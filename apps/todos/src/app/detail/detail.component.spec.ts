import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { RwUserService } from '@renwu/core';
import { BehaviorSubject } from 'rxjs';
import { DetailComponent } from './detail.component';

describe('personal checklist', () => {
  it('edits duplicate entries by position and keeps draft text until a save succeeds', () => {
    const first = { description: 'Check', is_done: false };
    const service = {
      personalTodoState: signal('ready'),
      todos: new BehaviorSubject([first, { ...first }]),
      updatePersonalTodos: jest.fn(),
      savePersonalTodos: jest.fn(),
    };
    TestBed.configureTestingModule({
      imports: [DetailComponent],
      providers: [{ provide: RwUserService, useValue: service }],
    });
    const fixture = TestBed.createComponent(DetailComponent);
    const view = fixture.componentInstance;
    expect(service.updatePersonalTodos).toHaveBeenCalled();
    view['update'](1, { is_done: true });
    expect(service.savePersonalTodos.mock.calls[0][0]).toEqual([
      first,
      { ...first, is_done: true },
    ]);
    expect(service.todos.value[1].is_done).toBe(false);
    view['draft'].set('  ');
    view['add']();
    expect(service.savePersonalTodos).toHaveBeenCalledTimes(1);
    view['draft'].set('  Review  ');
    view['add']();
    expect(service.savePersonalTodos.mock.calls[1][0][2]).toEqual({
      description: 'Review',
      is_done: false,
    });
    expect(view['draft']()).toBe('  Review  ');
    service.savePersonalTodos.mock.calls[1][1]();
    expect(view['draft']()).toBe('');
  });
});
