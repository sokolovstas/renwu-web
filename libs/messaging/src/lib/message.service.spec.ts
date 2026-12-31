import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { RwToastService } from '@renwu/components';
import {
  RW_CORE_SETTINGS,
  RwDataService,
  RwUserService,
  User,
} from '@renwu/core';
import {
  defer,
  EMPTY,
  NEVER,
  Subject,
  firstValueFrom,
  of,
  throwError,
} from 'rxjs';
import {
  DestinationInfo,
  DestinationType,
  MessageEvent,
  MessageEventType,
} from './data/messages.model';
import { RwMessagingDataService } from './data/messaging-data.service';
import type { MessageItem } from './message-item';
import { RwMessageService } from './message.service';

describe('recent conversations', () => {
  const users = ['a', 'b', 'c'].map((id) => ({ id, username: id }) as User);
  const getLastDestinations = jest.fn();
  const getDestination = jest.fn();
  const task = {
    destination: { id: 't', type: DestinationType.ISSUE },
    unreadCount: 3,
  };
  const contact = {
    destination: { id: 'c', type: DestinationType.USER },
    pulseCount: 2,
  };
  let service: RwMessageService;
  beforeEach(() => {
    getLastDestinations.mockReset();
    getDestination.mockReset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RwMessagingDataService,
          useValue: { getLastDestinations, getDestination },
        },
        {
          provide: RwUserService,
          useValue: {
            getUserById: (id: string) => users.find((u) => u.id === id),
          },
        },
        {
          provide: RwDataService,
          useValue: { getIssuesByIDBackgroundBuffered: () => EMPTY },
        },
        { provide: RwToastService, useValue: {} },
        { provide: TranslocoService, useValue: {} },
        { provide: RW_CORE_SETTINGS, useValue: {} },
      ],
    });
    service = TestBed.inject(RwMessageService);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('replays a failed read receipt online and keeps the next batches alive', () => {
    jest.useFakeTimers();
    const online = jest
      .spyOn(navigator, 'onLine', 'get')
      .mockReturnValue(false);
    try {
      const sent: string[][] = [];
      service.messagingDataService.markreadMessages = (ids) =>
        defer(() => {
          sent.push(ids);
          if (sent.length === 1) return throwError(() => ({ status: 0 }));
          if (sent.length === 3) return throwError(() => ({ status: 403 }));
          return of(undefined);
        });
      const enqueue = (id: string) => {
        service.markreadBuffer.next({ id } as MessageItem);
        jest.advanceTimersByTime(150);
      };
      enqueue('before');
      expect(sent).toEqual([['before']]);
      online.mockReturnValue(true);
      window.dispatchEvent(new Event('online'));
      enqueue('denied');
      enqueue('after');
      expect(sent).toEqual([['before'], ['before'], ['denied'], ['after']]);
    } finally {
      online.mockRestore();
    }
  });

  it('shares a live thread, retries its first page and releases the last viewer', () => {
    const send = jest.fn();
    service.subject = { send } as unknown as typeof service.subject;
    const messages = jest
      .spyOn(service, 'loadMessages')
      .mockReturnValueOnce(throwError(() => new Error('502')))
      .mockReturnValue(of({ items: [], leftAfter: 0, leftBefore: 0 }));
    jest.spyOn(service, 'loadPinnedMessages').mockReturnValue(EMPTY);
    jest
      .spyOn(service, 'loadSubThreads')
      .mockReturnValue(throwError(() => new Error('502')));
    const chat = service.getOrCreateDestination(task);
    chat.show(30);
    chat.show(30);
    expect(chat.loadState()).toBe('failed');
    expect(messages).toHaveBeenCalledTimes(1);
    chat.reload(30);
    expect(messages).toHaveBeenLastCalledWith(
      undefined,
      task.destination,
      30,
      0,
      false,
    );
    expect(chat.loadState()).toBe('ready');
    expect(send).toHaveBeenCalledTimes(1);
    chat.hide();
    expect(send).toHaveBeenCalledTimes(1);
    service.connected.next(true);
    expect(messages).toHaveBeenCalledTimes(3);
    chat.hide();
    service.connected.next(false);
    service.connected.next(true);
    expect(messages).toHaveBeenCalledTimes(3);
    expect(send).toHaveBeenLastCalledWith({
      command: 'unsubscribe_chat',
      data: task.destination,
    });
    expect(send).toHaveBeenCalledTimes(2);
  });
  it('retains the socket subscription used by another panel', () => {
    const send = jest.fn();
    service.subject = { send } as unknown as typeof service.subject;
    service.subscribeDestination(task.destination);
    service.subscribeDestination(task.destination);
    service.unsubscribeDestination(task.destination);
    expect(send).toHaveBeenCalledTimes(1);
    service.unsubscribeDestination(task.destination);
    service.unsubscribeDestination(task.destination);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('coalesces requests, retains recent order and counts on profile changes, and retries offline', () => {
    const pending = new Subject<DestinationInfo[]>();
    getLastDestinations
      .mockReturnValueOnce(pending)
      .mockReturnValueOnce(throwError(() => new Error('502')))
      .mockReturnValueOnce(of([]));
    service.updateUsersDestinations(users);
    service.loadLastDestinations();
    expect(getLastDestinations).toHaveBeenCalledTimes(1);
    expect(service.recentChatsState()).toBe('loading');
    pending.next([contact, task, task]);
    service.updateUsersDestinations(users);
    expect(getLastDestinations).toHaveBeenCalledTimes(1);
    expect(service.userDestinations.value.map((d) => d.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
    expect(service.recentChatsState()).toBe('ready');
    service.loadLastDestinations();
    expect(service.recentChatsState()).toBe('failed');
    expect(service.taskDestinations.value.map((d) => d.id)).toEqual(['t']);
    expect(service.unreadCount.value).toBe(3);
    expect(service.pulseCount.value).toBe(2);
    service.loadLastDestinations();
    expect(service.recentChatsState()).toBe('ready');
    expect(service.taskDestinations.value).toEqual([]);
    expect(service.pulseCount.value).toBe(0);
    expect(service.unreadCount.value).toBe(0);
  });
  it.each([EMPTY, NEVER])(
    'recovers after an empty or stalled response %#',
    (response) => {
      jest.useFakeTimers();
      getLastDestinations
        .mockReturnValueOnce(response)
        .mockReturnValueOnce(of([task]));
      service.loadLastDestinations();
      jest.advanceTimersByTime(10001);
      expect(service.recentChatsState()).toBe('failed');
      service.loadLastDestinations();
      expect(service.recentChatsState()).toBe('ready');
      expect(service.taskDestinations.value.length).toBe(1);
    },
  );
  it('never removes another conversation for an unknown chat and can reopen removed chats', async () => {
    getLastDestinations.mockReturnValue(of([task]));
    service.updateUsersDestinations(users);
    const other = { destination: { id: 'x', type: DestinationType.ISSUE } };
    const remove: MessageEvent = {
      eventType: MessageEventType.CHAT_REMOVE,
      chat: other,
      message: null,
    };
    service.updateDestination(remove);
    expect(service.taskDestinations.value.map((d) => d.id)).toEqual(['t']);
    service.updateDestination({
      ...remove,
      eventType: MessageEventType.CHAT_EDIT,
    });
    expect(service.taskDestinations.value.map((d) => d.id)).toEqual(['x', 't']);
    service.updateDestination(remove);
    expect(service.mapDestination.has('x')).toBe(false);
    getDestination.mockReturnValueOnce(of(other.destination));
    expect((await firstValueFrom(service.getDestination('x'))).id).toBe('x');
  });
});
