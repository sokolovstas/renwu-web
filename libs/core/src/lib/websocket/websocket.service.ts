import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoService } from '@jsverse/transloco';
import { RwToastService } from '@renwu/components';
import { RxWebsocketSubject } from '@renwu/utils';
import {
  BehaviorSubject,
  Subject,
  Observable,
  filter,
  merge,
  map,
  auditTime,
  distinctUntilChanged,
  defer,
  finalize,
} from 'rxjs';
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
  displayDisconnected = false;
  private revision = 0;
  private lastView = '';
  private needsResync = false;
  readonly resync = new Subject<void>();
  private readonly views = new Map<symbol, Set<string>>();
  private readonly ready = new Subject<Set<string>>();
  private acknowledged = new Set<string>();
  private requested = new Set<string>();
  private overflow = new Set<string>();
  private queued = false;

  issue: Subject<IssueEvent> = new Subject<IssueEvent>();
  container: Subject<ContainerEvent> = new Subject<ContainerEvent>();
  connections: Subject<ConnectionEvents> = new Subject<ConnectionEvents>();
  workbot: Subject<WorkbotEvent> = new Subject<WorkbotEvent>();
  user: Subject<UserEvent> = new Subject<UserEvent>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.subject?.complete());
    // Adding a project or changing membership changes the server-side scope.
    this.container
      .pipe(
        filter((event) => event.type !== 'container_milestone_update'),
        auditTime(200),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.views.size && this.connected.value) this.sendView(true);
      });
  }
  create(): void {
    if (this.subject) {
      this.subject.complete();
    }

    // Auth is via the HttpOnly `renwu-auth` cookie, which the browser
    // attaches to the WS handshake automatically — no token in JS reach.
    this.subject = new RxWebsocketSubject(this.settings.wsServerUrl);

    this.subject.connectionStatus
      .pipe(distinctUntilChanged())
      .subscribe((isConnected) => {
        if (isConnected == null) return;
        this.connected.next(isConnected);
        if (isConnected) {
          this.needsResync =
            this.displayDisconnected || !!this.acknowledged.size;
          this.sendView(true);
          if (this.displayDisconnected) this.websocketConnected();
        } else if (!this.displayDisconnected) {
          this.websocketDisconnected();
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
        case 'view_ready': {
          if (event.data !== this.revision) return;
          // Scope resolution runs asynchronously on the server. A first HTTP
          // read may have completed before the new interest became active.
          const added = new Set(
            [...this.requested].filter((id) => !this.acknowledged.has(id)),
          );
          this.acknowledged = this.requested;
          if (this.needsResync) {
            this.needsResync = false;
            this.resync.next();
          } else if (added.size) this.ready.next(added);
          return;
        }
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
  // Each subscriber owns a separate interest. Closing a side panel cannot
  // remove the projects or task IDs still in use by the page underneath.
  watchIssues(
    ids: string[] = ['*'],
    includePlanning = true,
  ): Observable<IssueEvent | null> {
    const interest = [...new Set(ids.filter((id) => id && id !== 'new'))];
    return defer(() => {
      const key = Symbol('issue-view');
      this.views.set(key, new Set(interest));
      this.queueView();
      return merge(
        this.onIssueEvent(interest),
        // For very large collections the server sends only project hints.
        // Never interpret another task's deletion as deletion of this task.
        this.issue.pipe(
          filter(
            (e) =>
              !!e.container &&
              interest.some((id) => this.overflow.has(id)) &&
              !this.matches(interest, e),
          ),
          map((): null => null),
        ),
        this.ready.pipe(
          filter((added) => interest.some((id) => added.has(id))),
          map((): null => null),
        ),
        this.resync.pipe(map((): null => null)),
        ...(includePlanning
          ? [
              this.workbot.pipe(
                filter((event) => event.type === 'end'),
                map((): null => null),
              ),
              this.onContainerEvent(interest).pipe(map((): null => null)),
            ]
          : []),
      ).pipe(
        finalize(() => {
          this.views.delete(key);
          this.queueView();
        }),
      );
    });
  }

  private matches(ids: string[], e: IssueEvent): boolean {
    const related = Array.isArray(e.issues) ? e.issues : [];
    return (
      ids.includes('*') ||
      ids.some((id) => id === e.container || related.includes(id))
    );
  }

  onIssueEvent(
    ids: string[] = ['*'],
    events: (IssueEventType | '*')[] = ['*'],
  ) {
    return this.issue.pipe(
      filter((e) => {
        const idInt = this.matches(ids, e);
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
  websocketDisconnected(): void {
    this.toastService.error(
      this.transloco.translate('Realtime sync disconnected'),
    );
    this.displayDisconnected = true;
  }
  websocketConnected(): void {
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
  // A list of mentions or chat threads can attach in the same render.
  // Send only the final union, keeping frames below the gateway's 8 KiB.
  private queueView(): void {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      if (this.connected.value) this.sendView();
    });
  }

  private sendView(force = false): void {
    const values = new Set([...this.views.values()].flatMap((ids) => [...ids]));
    const ids = [...values].filter((id) => id !== '*').sort();
    this.overflow = new Set(ids.splice(240));
    const projects = values.has('*') || this.overflow.size > 0;
    const key = JSON.stringify([projects, ids]);
    this.requested = values;
    if (!force && this.lastView === key) return;
    this.lastView = key;
    this.send('view', { path: '', ids, projects, revision: ++this.revision });
  }
}
