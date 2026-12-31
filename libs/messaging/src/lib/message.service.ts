import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RwToastService } from '@renwu/components';
import {
  Attachment,
  RW_CORE_SETTINGS,
  RwCoreSettings,
  RwDataService,
  RwUserService,
  User,
} from '@renwu/core';
import {
  JSONUtils,
  RxWebsocketSubject,
  testImageExtension,
} from '@renwu/utils';

import {
  BehaviorSubject,
  distinctUntilChanged,
  EMPTY,
  fromEvent,
  retry,
  timer,
  Observable,
  of,
  Subject,
  Subscription,
  throwIfEmpty,
  timeout,
  take,
  tap,
} from 'rxjs';
import {
  buffer,
  catchError,
  concatMap,
  debounceTime,
  map,
} from 'rxjs/operators';

import { TranslocoService } from '@jsverse/transloco';
import { formatISO } from 'date-fns';
import {
  Destination,
  DestinationInfo,
  DestinationType,
  Message,
  MessageEvent,
  MessageEventType,
  MessageType,
  MessagingSendCommand,
  UserDestinationInfo,
} from './data/messages.model';
import { RwMessagingDataService } from './data/messaging-data.service';
import {
  CommonMessageDestination,
  FavMessageDestination,
  MessageDestination,
  MessageDestinationInfo,
  MessageDestinationOptions,
  TaskMessageDestination,
  UserMessageDestination,
} from './message-destination';
import { MessageItem } from './message-item';

@Injectable({
  providedIn: 'root',
})
export class RwMessageService {
  userService = inject(RwUserService);
  messagingDataService = inject(RwMessagingDataService);
  dataService = inject(RwDataService);
  toastService = inject(RwToastService);
  private settings = inject<RwCoreSettings>(RW_CORE_SETTINGS);

  transloco = inject(TranslocoService);

  connected = new BehaviorSubject<boolean>(false);
  subject: RxWebsocketSubject<MessagingSendCommand, MessageEvent>;
  unreadCount: BehaviorSubject<number>;
  pulseCount: BehaviorSubject<number>;
  mapDestination = new Map<string, MessageDestination>();
  mention: boolean;
  // selectedTab: string;
  private readonly subscribeDestinationMap = new Map<
    string,
    { destination: Destination; listeners: number }
  >();

  private directoryReady = false;
  private directory?: Subscription;
  readonly recentChatsState = signal<'idle' | 'loading' | 'ready' | 'failed'>(
    'idle',
  );

  userDestinations: BehaviorSubject<UserMessageDestination[]>;
  taskDestinations: BehaviorSubject<TaskMessageDestination[]>;
  favDestination: FavMessageDestination;

  TEMP_MESSAGE_KEY = 'renwu_temp_messages';
  temp_messages: { [key: string]: string };

  displayDisconnected: boolean;
  arrayMessagesForMarkread: Message[];
  timeoutMarkread: number;

  // selectedDestination: BehaviorSubject<MessageDestination>;
  // selectedMessage: BehaviorSubject<{
  //   id: string;
  // }>;

  events: Subject<MessageEvent>;
  markreadBuffer: Subject<MessageItem>;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.directory?.unsubscribe();
      this.subject?.complete?.();
    });
    this.events = new Subject();
    this.unreadCount = new BehaviorSubject(0);
    this.pulseCount = new BehaviorSubject(0);
    this.favDestination = new FavMessageDestination(this);
    this.mapDestination.set(
      this.favDestination.id,
      this.favDestination as MessageDestination,
    );

    this.userDestinations = new BehaviorSubject<UserMessageDestination[]>([]);
    this.taskDestinations = new BehaviorSubject<TaskMessageDestination[]>([]);
    // this.selectedMessage = new BehaviorSubject<{ id: string }>(null);
    // this.selectedDestination = new BehaviorSubject<MessageDestination>(null);

    this.markreadBuffer = new Subject();

    this.markreadBuffer
      .pipe(
        buffer(this.markreadBuffer.pipe(debounceTime(100))),
        concatMap((result) => {
          const ids = [
            ...new Set(result.map((message) => message.id).filter(Boolean)),
          ];
          if (ids.length === 0) {
            return of(undefined);
          }
          // Retry only these specific IDs. A failed batch must not kill the queue.
          return this.messagingDataService.markreadMessages(ids).pipe(
            retry({
              count: 1,
              delay: (error) => {
                if (error?.status !== 0) return EMPTY;
                return navigator.onLine === false
                  ? fromEvent(window, 'online')
                  : timer(1000);
              },
            }),
            catchError(() => EMPTY),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }
  create(): void {
    this.temp_messages = JSONUtils.parseLocalStorage(this.TEMP_MESSAGE_KEY, {});
    if (this.subject) {
      this.subject.complete();
    }

    // Auth is via the HttpOnly `renwu-auth` cookie, which the browser
    // attaches to the WS handshake automatically — no token in JS reach.
    this.subject = new RxWebsocketSubject(this.settings.wsServerUrl);

    if (this.settings.isDebug) {
      this.subject.subscribe((value: MessageEvent) => {
        console.log('Incoming message socket message:');
        console.log(JSON.stringify(value));
      });
    }

    this.subject.connectionStatus
      .pipe(distinctUntilChanged())
      .subscribe((isConnected) => {
        if (isConnected == null) return;
        this.connected.next(isConnected);
        if (isConnected) {
          // Subscribe after reconnect
          if (this.subscribeDestinationMap.size > 0) {
            this.subscribeDestinationMap.forEach(({ destination }) => {
              this.subject.send({
                command: 'subscribe_chat',
                data: destination,
              });
            });
          }
          if (this.displayDisconnected) {
            this.toastService.success(
              this.transloco.translate('Messaging connected'),
            );
            this.toastService.clear(
              this.transloco.translate('Messaging disconnected'),
            );
          }
          this.displayDisconnected = false;
        } else {
          this.toastService.error(
            this.transloco.translate('Messaging disconnected'),
          );
          this.displayDisconnected = true;
        }
        if (isConnected && this.directoryReady) {
          this.loadLastDestinations();
        }
      });

    this.directory?.unsubscribe();
    this.directory = this.userService.userList.subscribe((users: User[]) => {
      // Ignore the directory's initial empty BehaviorSubject value.
      if (users.length || this.userService.currentUserValue) {
        this.updateUsersDestinations(users);
      }
    });

    this.subject.subscribe((value) => {
      this.events.next(value);
      this.updateDestination(value);
    });
  }
  // Mark read
  addInQueueForMarkread(message: MessageItem) {
    message.markAsRead();
  }
  markreadAllUnreadInDestination(destination: MessageDestination) {
    this.messagingDataService
      .markreadDestination(destination.info.destination, MessageType.REGULAR)
      .pipe(catchError(() => EMPTY))
      .subscribe(() => {
        destination.info.unreadCount = 0;
        destination.unreadCount.next(0);
        this.updateCountMessages();
      });
  }
  markreadAllPulseInDestination(destination: MessageDestination) {
    this.messagingDataService
      .markreadDestination(destination.info.destination, MessageType.PULSE)
      .pipe(catchError(() => EMPTY))
      .subscribe(() => {
        destination.info.pulseCount = 0;
        destination.pulseCount.next(0);
        this.updateCountMessages();
      });
  }
  // Subscribe for live updates
  subscribeDestination(destination: Destination) {
    if (destination.id === 'new') {
      return;
    }
    const active = this.subscribeDestinationMap.get(destination.id);
    if (active) {
      active.listeners++;
      return;
    }
    this.subscribeDestinationMap.set(destination.id, {
      destination,
      listeners: 1,
    });
    this.subject.send({ command: 'subscribe_chat', data: destination });
  }
  unsubscribeDestination(destination: Destination) {
    if (destination.id === 'new') {
      return;
    }
    const active = this.subscribeDestinationMap.get(destination.id);
    if (!active || --active.listeners > 0) return;
    this.subscribeDestinationMap.delete(destination.id);
    this.subject.send({ command: 'unsubscribe_chat', data: destination });
  }
  // Send wrapped file message
  postFileMessage(
    destination: Destination,
    url: string,
    fileName: string,
    message?: string,
  ) {
    const href = `${this.settings.mediaUrl}/${url}`;
    const imageText = message || fileName;
    let postMessage = '';

    if (testImageExtension(fileName)) {
      postMessage = `[${fileName}](${href}):\n`;
      postMessage += `![${imageText}](${href})\n`;
    } else {
      postMessage = `[${fileName}](${href})\n`;
    }

    return this.messagingDataService.postMessage({
      destination: destination,
      message: postMessage,
      isExternal: false,
    });
  }
  // Send message
  postMessage(destination: Destination, message: string, external: boolean) {
    // destination.id = "123"
    return this.messagingDataService.postMessage({
      destination: destination,
      message: message,
      isExternal: external,
    });
  }
  // Prepare fake empty message
  prepareNewMessage(
    destination: Destination,
    message: string,
    external: boolean,
  ): Message {
    const time = new Date().toISOString();
    const emptyMessage: Message = {
      id: 'sending: ' + time.toString(),
      message: message,
      createTime: time,
      editTime: time,
      destination: destination,
      isRead: true,
      isExternal: external,
      author: {
        id: this.userService.getId(),
        name: this.userService.getFullName(),
        avatarId: this.userService.getUser().avatar_id,
      },
    };
    return emptyMessage;
  }
  // Delete message
  deleteMessage(message: MessageItem): Observable<void> {
    return this.messagingDataService.deleteMessage(message.id);
  }
  // Update message
  updateMessage(
    id: string,
    text: string,
    isExternal: boolean,
  ): Observable<void> {
    return this.messagingDataService.updateMessage(
      id,
      text,
      formatISO(new Date()),
      isExternal,
    );
  }
  // FIXME: Remove this method
  // // Save open destinations to localstorage
  // saveOpenDestination(id: string, destination: DestinationInfo) {
  //   const t = JSONUtils.parseLocalStorage<Destination>(
  //     'renwu_open_destination',
  //     {},
  //   );
  //   JSONUtils.setLocalStorage(
  //     'renwu_open_destination',
  //     destination.destination,
  //   );
  // }
  // // Load open destinations from localstorage
  // loadOpenDestination(id: string) {
  //   const destination = JSONUtils.parseLocalStorage<Destination>(
  //     'renwu_open_destination',
  //     null,
  //   );
  //   if (destination[id]) {
  //     return destination[id];
  //   }
  //   return [];
  // }
  // Temp messages
  setTempMessage(destination: Destination, message: string) {
    if (!destination) {
      return;
    }
    this.temp_messages[destination.id] = message;
    JSONUtils.setLocalStorage(this.TEMP_MESSAGE_KEY, this.temp_messages);
  }
  clearTempMessage(destination: Destination) {
    if (!destination) {
      return;
    }
    this.temp_messages[destination.id] = null;
    JSONUtils.setLocalStorage(this.TEMP_MESSAGE_KEY, this.temp_messages);
  }
  getTempMessage(destination: Destination) {
    if (!destination || destination.id === 'new') {
      return '';
    }
    return this.temp_messages[destination.id] || '';
  }

  // Update last destinations on event
  updateDestination(messageEvent: MessageEvent) {
    if (!messageEvent.chat?.destination?.id) return;
    const taskDestinations = [...this.taskDestinations.value];
    const userDestinations = [...this.userDestinations.value];

    if (messageEvent.eventType === MessageEventType.CHAT_EDIT) {
      const destination = this.getOrCreateDestination(messageEvent.chat);
      this.spliceDisplayedDestinations(
        taskDestinations,
        userDestinations,
        messageEvent.chat,
      );

      if (messageEvent.chat.destination.type === DestinationType.ISSUE) {
        taskDestinations.unshift(destination as TaskMessageDestination);
      }
      if (messageEvent.chat.destination.type === DestinationType.USER) {
        userDestinations.unshift(destination as UserMessageDestination);
      }

      this.taskDestinations.next(taskDestinations);
      this.userDestinations.next(userDestinations);
      this.updateCountMessages();
    } else if (messageEvent.eventType === MessageEventType.CHAT_REMOVE) {
      this.spliceDisplayedDestinations(
        taskDestinations,
        userDestinations,
        messageEvent.chat,
      );
      this.removeDestination(messageEvent.chat);
      this.taskDestinations.next(taskDestinations);
      this.userDestinations.next(userDestinations);
      this.updateCountMessages();
    }
  }
  // Update unread messages
  updateCountMessages(): void {
    const taskDestinations = this.taskDestinations.getValue();
    const userDestinations = this.userDestinations.getValue();

    let unreadCount = 0;
    let pulseCount = 0;
    for (let i = 0; i < taskDestinations.length; ++i) {
      unreadCount += taskDestinations[i].unreadCount.getValue();
      pulseCount += taskDestinations[i].pulseCount.getValue();
    }
    for (let i = 0; i < userDestinations.length; ++i) {
      unreadCount += userDestinations[i].unreadCount.getValue();
      pulseCount += userDestinations[i].pulseCount.getValue();
    }
    this.unreadCount.next(unreadCount);
    this.pulseCount.next(pulseCount);
  }
  loadLastDestinations(): void {
    if (this.recentChatsState() === 'loading') return;
    this.recentChatsState.set('loading');
    this.messagingDataService
      .getLastDestinations()
      .pipe(
        timeout({ first: 10000 }),
        take(1),
        throwIfEmpty(),
        tap((chats) => this.applyRecentChats(chats)),
      )
      .subscribe({
        next: () => this.recentChatsState.set('ready'),
        error: () => this.recentChatsState.set('failed'),
      });
  }

  private applyRecentChats(chats: DestinationInfo[]) {
    const contacts = new Map(
      this.userDestinations.value.map((user) => [user.id, user]),
    );
    const recent: UserMessageDestination[] = [];
    const tasks = new Map<string, TaskMessageDestination>();
    for (const chat of chats) {
      const id = chat?.destination?.id;
      if (!id) continue;
      if (chat.destination.type === DestinationType.ISSUE && !tasks.has(id)) {
        tasks.set(
          id,
          this.getOrCreateDestination(chat) as TaskMessageDestination,
        );
      }
      if (chat.destination.type === DestinationType.USER && contacts.has(id)) {
        const user = contacts.get(id);
        user.updateInfo(chat);
        recent.push(user);
        contacts.delete(id);
      }
    }
    for (const contact of contacts.values()) {
      contact.updateInfo({ unreadCount: 0, pulseCount: 0 });
    }
    this.taskDestinations.next([...tasks.values()]);
    this.userDestinations.next([...recent, ...contacts.values()]);
    this.updateCountMessages();
  }

  updateUsersDestinations(users: User[]) {
    // Keep recent contacts and their unread counts when profile data changes.
    const active = new Map(
      users
        .filter(
          (user) =>
            user.type !== 'dummy' &&
            user.status !== 'deleted' &&
            user.status !== 'pending',
        )
        .map((user) => [user.id, user]),
    );
    const contacts: UserMessageDestination[] = [];
    for (const contact of this.userDestinations.value) {
      const user = active.get(contact.id);
      if (!user) continue;
      contact.info.name = user.username || user.full_name;
      contact.info.user = user;
      contact.item.next(user);
      contact.isExternal.next(user.type === 'external');
      contacts.push(contact);
      active.delete(contact.id);
    }
    for (const user of active.values()) {
      const info: UserDestinationInfo = {
        destination: { id: user.id, type: DestinationType.USER },
        name: user.username || user.full_name,
        user,
      };
      contacts.push(
        this.getOrCreateDestination(info) as UserMessageDestination,
      );
    }
    this.userDestinations.next(contacts);
    this.updateCountMessages();
    if (!this.directoryReady) {
      this.directoryReady = true;
      this.loadLastDestinations();
    }
  }

  getDestination(
    id: string,
    type?: DestinationType,
  ): Observable<MessageDestination> {
    if (this.mapDestination.has(id)) {
      return of(this.mapDestination.get(id));
    }
    return this.messagingDataService.getDestination(id).pipe(
      map((d) => {
        // Do not poison the destination cache with a failed deep link.
        if (
          d?.id === id &&
          d.type &&
          d.type !== DestinationType.UNKNOWN_DESTINATION_TYPE
        ) {
          return this.getOrCreateDestination({ destination: d });
        }
        return type
          ? this.getOrCreateDestination({ destination: { id, type } })
          : null;
      }),
      catchError(() =>
        of(
          type
            ? this.getOrCreateDestination({ destination: { id, type } })
            : null,
        ),
      ),
    );
  }
  getOrCreateDestination(
    info: DestinationInfo,
    options?: MessageDestinationOptions,
  ): MessageDestination {
    const existing = this.mapDestination.get(info.destination.id);
    if (existing) {
      existing.updateInfo(info);
      return existing;
    }
    const destination = new CommonMessageDestination(
      this,
      info,
      options,
    ) as MessageDestination;
    this.mapDestination.set(destination.id, destination);
    return destination;
  }
  createMessageSubDestination(message: MessageItem): MessageDestination {
    const sub = this.getOrCreateDestination(
      {
        name: message.text.getValue(),
        destination: {
          id: message.id,
          type: DestinationType.MESSAGE,
        },
        message: message,
      } as MessageDestinationInfo,
      {
        root: message.destination,
      },
    );
    message.destination.setSubDestination(sub);
    return sub;
  }
  removeDestination(info: DestinationInfo) {
    this.mapDestination.delete(info.destination.id);
  }
  spliceDisplayedDestinations(
    taskDestinations: TaskMessageDestination[],
    userDestinations: UserMessageDestination[],
    info: DestinationInfo,
  ) {
    if (info.destination.type === DestinationType.ISSUE) {
      const i = taskDestinations.findIndex((d) => d.id === info.destination.id);
      if (i >= 0) taskDestinations.splice(i, 1);
    }
    if (info.destination.type === DestinationType.USER) {
      const i = userDestinations.findIndex((d) => d.id === info.destination.id);
      if (i >= 0) userDestinations.splice(i, 1);
    }
  }
  loadSubThreads(destination: Destination) {
    return this.messagingDataService.getSubDestinations(destination);
  }
  loadMessages(
    startMessage: string,
    destination: Destination,
    past: number,
    future: number,
    withChildren: boolean,
  ) {
    return this.messagingDataService.getMessages(
      startMessage,
      destination,
      past,
      future,
      withChildren,
      false,
    );
  }
  loadPinnedMessages(destination: Destination, withChildren: boolean) {
    return this.messagingDataService.getMessages(
      undefined,
      destination,
      999999,
      0,
      withChildren,
      true,
    );
  }
  loadMessage(id: string) {
    return this.messagingDataService.getMessage(id);
  }
  addAttachment(id: string, attachment: Attachment) {
    return this.dataService.addIssueAttachment(id, attachment);
  }
  pinMessage(message: MessageItem) {
    return this.messagingDataService.pinMessage(message.id, !message.pinned);
  }
  favMessage(message: MessageItem) {
    return this.messagingDataService.favMessage(message.id, !message.favorite);
  }
  loadFavMessage() {
    return this.messagingDataService.getFavMessages();
  }
}
