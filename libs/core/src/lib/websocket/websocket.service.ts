import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { RwToastService } from '@renwu/components';
import { RxWebsocketSubject } from '@renwu/utils';
import { BehaviorSubject, Subject, filter } from 'rxjs';
import { RW_CORE_SETTINGS, RwCoreSettings } from '../settings-token';
import {
  ConnectionEvents,
  ContainerEvent,
  ContainerEventType,
  CoreEventWrapper,
  CoreSendCommand,
  IssueEvent,
  IssueEventType,
  UserEvent,
  WorkbotEvent,
} from './websocket.model';

@Injectable({
  providedIn: 'root',
})
export class RwWebsocketService {
  private toastService = inject(RwToastService);
  private settings = inject<RwCoreSettings>(RW_CORE_SETTINGS);

  transloco = inject(TranslocoService);

  connected = new BehaviorSubject<boolean>(false);
  subject: RxWebsocketSubject<CoreSendCommand, CoreEventWrapper>;
  displayDisconnected: boolean;
  viewPath = '';
  viewIDs = new Map<ViewType | symbol, Set<string>>();

  issue: Subject<IssueEvent> = new Subject<IssueEvent>();
  container: Subject<ContainerEvent> = new Subject<ContainerEvent>();
  connections: Subject<ConnectionEvents> = new Subject<ConnectionEvents>();
  workbot: Subject<WorkbotEvent> = new Subject<WorkbotEvent>();
  user: Subject<UserEvent> = new Subject<UserEvent>();

  constructor() {
    this.viewPath = '';
    this.viewIDs = new Map<ViewType | symbol, Set<string>>();
  }
  create(): void {
    if (this.subject) {
      this.subject.complete();
    }

    // Auth is via the HttpOnly `renwu-auth` cookie, which the browser
    // attaches to the WS handshake automatically — no token in JS reach.
    this.subject = new RxWebsocketSubject(this.settings.wsServerUrl);

    this.subject.connectionStatus.subscribe((isConnected) => {
      this.connected.next(isConnected);
      if (isConnected && this.displayDisconnected) {
        this.webscoketConnected();
      } else if (!isConnected) {
        this.webscoketDisconnected();
      }
    });

    if (this.settings.isDebug) {
      this.subject.subscribe((value) => {
        console.log('Incoming core socket message:');
        console.log(JSON.stringify(value));
      });
    }

    this.subject.subscribe((event: CoreEventWrapper) => {
      switch (event.type) {
        case 'issue':
          this.issue.next(event.data);
          return;
        case 'container':
          this.container.next(event.data);
          return;
        case 'connections':
          this.connections.next(event.data);
          return;
        case 'workbot':
          this.workbot.next(event.data);
          return;
        case 'user':
          this.user.next(event.data);
          return;
      }
    });
  }
  onIssueEvent(
    ids: string[] = ['*'],
    events: (IssueEventType | '*')[] = ['*'],
  ) {
    return this.issue.pipe(
      filter((e) => {
        const related = Array.isArray(e.issues) ? e.issues : [];
        const idInt =
          ids[0] === '*' ||
          ids.some((x) => related.includes(x) || x === e.container);
        const eventInt = events[0] === '*' || events.includes(e.type);
        return idInt && eventInt;
      }),
    );
  }
  onContainerEvent(
    ids: string[] = ['*'],
    events: (ContainerEventType | '*')[] = ['*'],
  ) {
    return this.container.pipe(
      filter((e) => {
        const idInt =
          ids[0] === '*' ||
          ids.filter((x) => [e.container].includes(x)).length > 0;
        const eventInt = events[0] === '*' || events.includes(e.type);
        return idInt && eventInt;
      }),
    );
  }
  webscoketDisconnected(): void {
    this.toastService.error(
      this.transloco.translate('Realtime sync disconnected'),
    );
    this.displayDisconnected = true;
  }
  webscoketConnected(): void {
    if (this.viewPath) {
      this.sendView();
    }
    this.toastService.success(
      this.transloco.translate('Realtime sync connected'),
    );
    this.toastService.clear(
      this.transloco.translate('Realtime sync disconnected'),
    );
    this.displayDisconnected = false;
  }
  send<T extends CoreSendCommand>(
    command: T['command'],
    data: T['data'],
  ): void {
    const payload = { command: command, data: data };
    if (this.settings.isDebug) {
      console.log('Send to core socket:');
      console.log(JSON.stringify(payload));
    }
    if (this.subject) {
      this.subject.send(payload);
    }
  }
  clearView(): void {
    this.viewPath = '';
  }
  pushView(path: string): void {
    this.viewPath = path;
  }
  pushId(view: ViewType, id: string): void {
    if (!this.viewIDs.has(view)) {
      this.viewIDs.set(view, new Set());
    }
    this.viewIDs.get(view).add(id);
  }
  clearId(view: ViewType) {
    this.viewIDs.set(view, new Set());
  }
  // A side panel may contain a second list over a dashboard or a filter.
  // Keep each list's subscriptions independent until the last view closes.
  trackList(key: symbol, ids: string[]): void {
    if (!ids.length) {
      if (!this.viewIDs.delete(key)) return;
    } else {
      const previous = this.viewIDs.get(key);
      if (previous?.size === ids.length && ids.every((id) => previous.has(id)))
        return;
      this.viewIDs.set(key, new Set(ids));
    }
    this.sendView();
  }
  sendView(): void {
    this.send('view', {
      path: this.viewPath,
      ids: [
        ...new Set(
          Array.from(this.viewIDs.values()).flatMap((ids) => [...ids]),
        ),
      ],
    });
  }
}

export type ViewType = 'issuedetail' | 'route' | 'issuelist';
