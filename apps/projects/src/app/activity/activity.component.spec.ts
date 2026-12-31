import { TestBed } from '@angular/core/testing';
import {
  DestinationType,
  Message,
  MessageEvent,
  MessageEventType,
  RwMessageService,
} from '@renwu/messaging';
import { BehaviorSubject, EMPTY, Subject, of, throwError } from 'rxjs';
import { ProjectService } from '../project.service';
import { ActivityComponent } from './activity.component';

describe('Project activity', () => {
  const project = { id: 'p', key: 'P', title: 'Demo' };
  const destination = { id: 'p', type: DestinationType.CONTAINER };
  function item(id: string, day = 25): Message {
    return {
      id,
      createTime: `2026-11-${day}T12:00:00Z`,
      destination,
      message: id,
    } as Message;
  }
  function setup() {
    const events = new Subject<MessageEvent>();
    const service = {
      events,
      connected: new BehaviorSubject(true),
      loadMessages: jest.fn(),
      subscribeDestination: jest.fn(),
      unsubscribeDestination: jest.fn(),
      userService: { getUserById: jest.fn() },
    };
    TestBed.configureTestingModule({
      imports: [ActivityComponent],
      providers: [{ provide: RwMessageService, useValue: service }],
    }).overrideComponent(ActivityComponent, {
      set: { template: '', imports: [] },
    });
    const current = TestBed.inject(ProjectService).currentProject;
    const fixture = TestBed.createComponent(ActivityComponent);
    const emit = (eventType: MessageEventType, message: Message) =>
      events.next({ eventType, message, chat: { destination } });
    return {
      current,
      fixture,
      component: fixture.componentInstance,
      service,
      emit,
    };
  }
  it('groups changes by local day and still shows old text messages without a payload', () => {
    const { current, service, component } = setup();
    expect(service.loadMessages).not.toHaveBeenCalled();
    const payload = JSON.stringify([
      { key: 'P-42', id: 'i', title: 'Task', field_name: 'title' },
    ]);
    service.loadMessages.mockReturnValue(
      of({
        items: [
          item('old', 21),
          { ...item('new'), payload, author: { id: 'u1', name: 'Ann' } },
          { ...item('text'), payload: 'broken' },
          { ...item('hidden'), message: ' ' },
          null,
        ],
      }),
    );
    current.next(project);
    expect(component.days().map((day) => day.entries.map((e) => e.id))).toEqual(
      [['new', 'text'], ['old']],
    );
    expect(component.days()[0].entries[0].change).toMatchObject({
      source: { key: 'P-42' },
      author: { full_name: 'Ann' },
    });
    expect(component.loading()).toBe(false);
  });
  it('merges missed pulses into older activity after reconnect', () => {
    const { current, service, component } = setup();
    service.loadMessages
      .mockReturnValueOnce(of({ items: [item('existing', 21)] }))
      .mockReturnValueOnce(of({ items: [item('missed', 23)] }));
    current.next(project);
    service.connected.next(false);
    service.connected.next(true);
    service.connected.next(true);
    expect(service.loadMessages).toHaveBeenCalledTimes(2);
    expect(component.days().flatMap((g) => g.entries.map((e) => e.id))).toEqual(
      ['missed', 'existing'],
    );
  });

  it('paginates with an inclusive cursor and does not overwrite edits or revive deletions', () => {
    const { current, service, component, emit } = setup();
    const older = new Subject();
    service.loadMessages
      .mockReturnValueOnce(
        of({ items: [item('first'), item('cursor', 23)], leftBefore: 2 }),
      )
      .mockReturnValueOnce(older);
    current.next(project);
    expect(component.remaining()).toBe(2);
    component.nextPage.next();
    component.nextPage.next();
    expect(service.loadMessages).toHaveBeenCalledTimes(2);
    expect(service.loadMessages).toHaveBeenLastCalledWith(
      'cursor',
      destination,
      50,
      0,
      false,
    );
    emit(MessageEventType.EDIT, { ...item('cursor', 23), message: 'updated' });
    emit(MessageEventType.ADD, item('second', 26));
    emit(MessageEventType.DELETE, item('gone', 21));
    emit(MessageEventType.ADD, {
      ...item('elsewhere'),
      destination: { ...destination, id: 'other' },
    });
    older.next({
      items: [item('cursor', 23), item('gone', 21), item('last', 20)],
    });
    older.complete();
    expect(
      component.days().flatMap((g) => g.entries.map((e) => e.text)),
    ).toEqual(['second', 'first', 'updated', 'last']);
    expect(component.remaining()).toBe(0);
    expect(component.loading()).toBe(false);
  });
  it('keeps a failed page retryable, even when the request completes without data', () => {
    const { current, service, component } = setup();
    service.loadMessages
      .mockReturnValueOnce(EMPTY)
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of({}));
    current.next(project);
    expect(component.failed()).toBe(true);
    component.nextPage.next();
    expect(component.failed()).toBe(true);
    expect(component.loading()).toBe(false);
    component.nextPage.next();
    expect(component.failed()).toBe(false);
    expect(component.days()).toEqual([]);
  });
  it('releases live and pending subscriptions on project change and teardown', () => {
    const { current, service, component, fixture } = setup();
    const old = new Subject();
    service.loadMessages
      .mockReturnValueOnce(old)
      .mockReturnValueOnce(of({ items: [item('fresh')] }));
    current.next(project);
    current.next({ ...project, title: 'Renamed' });
    expect(service.subscribeDestination).toHaveBeenCalledTimes(1);
    current.next({ ...project, id: 'other' });
    expect(old.observed).toBe(false);
    expect(service.unsubscribeDestination).toHaveBeenCalledWith(destination);
    expect(component.days()[0].entries[0].id).toBe('fresh');
    fixture.destroy();
    expect(service.events.observed).toBe(false);
    expect(service.unsubscribeDestination).toHaveBeenLastCalledWith({
      ...destination,
      id: 'other',
    });
  });
});
