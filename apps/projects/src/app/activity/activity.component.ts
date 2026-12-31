import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import { RwButtonComponent, RwDatePipe } from '@renwu/components';
import {
  AvatarComponent,
  injectRouteActive,
  IssueHistoryItemComponent,
  IssueHrefComponent,
  RwFormatUserPipe,
  User,
  PulseIssueChangeEvent,
} from '@renwu/core';
import {
  DestinationType,
  Message,
  MessageEventType,
  pulseFromMessage,
  RwMessageService,
} from '@renwu/messaging';
import {
  EMPTY,
  Subject,
  catchError,
  combineLatest,
  skip,
  distinctUntilChanged,
  exhaustMap,
  filter,
  finalize,
  map,
  merge,
  startWith,
  switchMap,
  tap,
  throwIfEmpty,
} from 'rxjs';
import { ProjectService } from '../project.service';

interface ActivityEntry {
  id: string;
  date: number;
  author?: User;
  text: string;
  change?: PulseIssueChangeEvent;
}
function timestamp(item: Message): number {
  return Date.parse(item.createTime) || 0;
}

@Component({
  selector: 'renwu-projects-activity',
  standalone: true,
  imports: [
    IssueHistoryItemComponent,
    IssueHrefComponent,
    AvatarComponent,
    RwFormatUserPipe,
    RwPageComponent,
    TranslocoPipe,
    RwButtonComponent,
    RwDatePipe,
  ],
  templateUrl: './activity.component.html',
  styleUrl: './activity.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ActivityComponent {
  private readonly messages = inject(RwMessageService);
  private readonly project = inject(ProjectService);
  private readonly items = signal<ActivityEntry[]>([]);
  readonly currentProject = toSignal(this.project.currentProject);
  readonly nextPage = new Subject<void>();
  readonly remaining = signal(0);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly days = computed(() => {
    const events = this.items();
    const groups = new Map<number, typeof events>();
    for (const event of events) {
      if (!event.change && !event.text?.trim()) continue;
      const day = event.date ? new Date(event.date).setHours(0, 0, 0, 0) : 0;
      if (!groups.has(day)) groups.set(day, []);
      groups.get(day).push(event);
    }
    return Array.from(groups, ([date, entries]) => ({ date, entries }));
  });

  private asEntry(message: Message): ActivityEntry {
    const author =
      message.author &&
      (this.messages.userService.getUserById(message.author.id) ?? {
        id: message.author.id,
        full_name: message.author.name,
        avatar_id: message.author.avatarId,
      });
    const change = pulseFromMessage(message, author);
    return {
      id: message.id,
      date: timestamp(message),
      author,
      change,
      text: typeof message.message === 'string' ? message.message : '',
    };
  }

  constructor() {
    combineLatest([this.project.currentProject, injectRouteActive()])
      .pipe(
        map(([p, active]) => (active ? p?.id : undefined)),
        distinctUntilChanged(),
        switchMap((id) => {
          this.items.set([]);
          this.remaining.set(0);
          this.failed.set(false);
          this.loading.set(true);
          if (!id) return EMPTY;
          const destination = { id, type: DestinationType.CONTAINER };
          const records = new Map<
            string,
            { message: Message; entry: ActivityEntry }
          >();
          const put = (message: Message) =>
            records.set(message.id, { message, entry: this.asEntry(message) });
          const deleted = new Set<string>();
          const render = () =>
            this.items.set(
              [...records.values()]
                .map((record) => record.entry)
                .sort((a, b) => b.date - a.date),
            );
          let cursor: string | undefined;
          this.messages.subscribeDestination(destination);
          const updates = this.messages.events.pipe(
            filter(
              (event) =>
                event.message?.destination?.id === id &&
                event.message.destination.type === destination.type &&
                !!event.message.id,
            ),
            tap(({ eventType, message }) => {
              if (eventType === MessageEventType.DELETE) {
                records.delete(message.id);
                deleted.add(message.id);
              } else if (
                eventType === MessageEventType.ADD ||
                eventType === MessageEventType.EDIT
              ) {
                if (
                  eventType === MessageEventType.EDIT &&
                  deleted.has(message.id)
                )
                  return;
                deleted.delete(message.id);
                put({
                  ...records.get(message.id)?.message,
                  ...message,
                });
              } else return;
              render();
            }),
          );
          const pages = this.nextPage.pipe(
            startWith(undefined),
            exhaustMap(() => {
              this.failed.set(false);
              this.loading.set(true);
              return this.messages
                .loadMessages(cursor, destination, cursor ? 50 : 100, 0, false)
                .pipe(
                  throwIfEmpty(),
                  tap((page) => {
                    const ordered = (
                      Array.isArray(page.items) ? page.items : []
                    )
                      .filter((item) => item?.id)
                      .sort((a, b) => timestamp(a) - timestamp(b));
                    // getnext includes the cursor. Keep newer realtime edits and avoid repeating the same page.
                    const oldest = ordered[0]?.id;
                    this.remaining.set(
                      oldest && oldest !== cursor
                        ? Math.max(0, page.leftBefore || 0)
                        : 0,
                    );
                    cursor = oldest ?? cursor;
                    for (const item of ordered) {
                      if (!records.has(item.id) && !deleted.has(item.id))
                        put(item);
                    }
                    render();
                  }),
                  catchError(() => {
                    this.failed.set(true);
                    return EMPTY;
                  }),
                  finalize(() => this.loading.set(false)),
                );
            }),
          );
          // Rejoining the pulse channel restores future events. Read its head
          // once as well, retaining any older pages the user already opened.
          const catchUp = this.messages.connected.pipe(
            distinctUntilChanged(),
            skip(1),
            filter(Boolean),
            switchMap(() =>
              this.messages
                .loadMessages(undefined, destination, 100, 0, false)
                .pipe(
                  tap((page) => {
                    for (const item of page.items ?? []) {
                      if (
                        item?.id &&
                        !records.has(item.id) &&
                        !deleted.has(item.id)
                      )
                        put(item);
                    }
                    render();
                  }),
                  catchError(() => EMPTY),
                ),
            ),
          );
          return merge(updates, pages, catchUp).pipe(
            finalize(() => this.messages.unsubscribeDestination(destination)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }
}
