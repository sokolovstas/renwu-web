import { TestBed } from '@angular/core/testing';

import { provideLocationMocks } from '@angular/common/testing';
import { provideRouter } from '@angular/router';
import { EMPTY, Subject, of } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { IssueTodo } from '../issue/issue.model';
import type { User } from './user.model';
import { RwUserService } from '../user/user.service';

describe('RwUserService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [RwUserService, provideRouter([]), provideLocationMocks()],
    });
  });

  it('uses the profile timezone even for partial users and honors explicit overrides', () => {
    const service = TestBed.inject(RwUserService);
    const user = { id: 'one', settings: { time_zone_name: 'Etc/UTC' } } as User;
    jest.spyOn(service, 'getUser').mockReturnValue(user);
    expect(service.getTimeZone({ id: user.id } as User)).toBe('Etc/UTC');
    expect(
      service.getTimeZone({
        settings: { time_zone_name: 'Asia/Tokyo' },
      } as User),
    ).toBe('Asia/Tokyo');
  });

  it('falls back to browser time when timezone data is unusable', () => {
    const service = TestBed.inject(RwUserService);
    const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(
      service.getTimeZone({
        settings: { time_zone_name: 'no/such_timezone' },
      } as User),
    ).toBe(localZone);
    expect(service.getTimeZone()).toBe(localZone);
  });

  it('prevents partial or overlapping personal checklist replacements', () => {
    const service = TestBed.inject(RwUserService);
    const data = TestBed.inject(RwDataService);
    const saving = new Subject<IssueTodo[]>();
    const first = { description: 'First', is_done: false };
    jest
      .spyOn(data, 'getPersonalTodos')
      .mockReturnValueOnce(EMPTY)
      .mockReturnValue(of([first]));
    const save = jest
      .spyOn(data, 'savePersonalTodos')
      .mockReturnValueOnce(saving)
      .mockReturnValue(of([]));
    service.updatePersonalTodos();
    expect(service.personalTodoState()).toBe('load-error');
    service.savePersonalTodos([]);
    expect(save).not.toHaveBeenCalled();
    service.updatePersonalTodos();
    service.savePersonalTodos([]);
    service.savePersonalTodos([]);
    expect(save).toHaveBeenCalledTimes(1);
    saving.complete();
    expect(service.personalTodoState()).toBe('save-error');
    expect(service.todos.value).toEqual([first]);
    service.savePersonalTodos([]);
    expect(service.personalTodoState()).toBe('ready');
    expect(service.todos.value).toEqual([]);
  });
});
