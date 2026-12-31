import {
  Component,
  ChangeDetectionStrategy,
  EventEmitter,
  Output,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent, RwTextInputComponent } from '@renwu/components';
import {
  RwDataService,
  injectIssueUpdates,
  refreshOn,
  RwPolicyService,
  RwUserService,
  UserStatic,
} from '@renwu/core';
import {
  Subject,
  defer,
  catchError,
  defaultIfEmpty,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { DestinationType } from '../data/messages.model';
import { DestinationComponent } from '../destination/destination.component';
import { MessageDestination } from '../message-destination';
import { RwMessageService } from '../message.service';

@Component({
  selector: 'renwu-messaging-destinations',
  standalone: true,
  imports: [
    RwTextInputComponent,
    RwButtonComponent,
    FormsModule,
    DestinationComponent,
    TranslocoPipe,
  ],
  templateUrl: './destinations.component.html',
  styleUrl: './destinations.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DestinationsComponent {
  private readonly data = inject(RwDataService);
  private readonly updates = injectIssueUpdates();
  private readonly users = inject(RwUserService);
  readonly chats = inject(RwMessageService);
  readonly active = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((p) => p.get('destinationId')?.split(':')[0]),
    ),
  );
  private readonly canMessage = toSignal(
    inject(RwPolicyService).canCreatePrivateMessage(),
  );
  private readonly tasks = toSignal(this.chats.taskDestinations, {
    initialValue: [],
  });
  private readonly contacts = toSignal(this.chats.userDestinations, {
    initialValue: [],
  });
  readonly searchValue = signal('');
  readonly expanded = signal(false);
  readonly maxUsers = 10;
  @Output() readonly selected = new EventEmitter<MessageDestination>();

  private readonly searchRequests = new Subject<string>();
  readonly search = toSignal(
    this.searchRequests.pipe(
      switchMap((query) => {
        const failure = { state: 'failed', items: [] as MessageDestination[] };
        if (!query)
          return of({ state: 'idle', items: [] as MessageDestination[] });
        return defer(() => this.data.quickSearch(query)).pipe(
          map((result) => ({
            state: 'ready',
            items: (result.issues ?? [])
              .filter((issue) => issue.id)
              .map(
                (issue) =>
                  this.chats.mapDestination.get(issue.id) ??
                  this.chats.getOrCreateDestination({
                    destination: { id: issue.id, type: DestinationType.ISSUE },
                    name: issue.key + ' · ' + issue.title,
                  }),
              ),
          })),
          defaultIfEmpty(failure),
          catchError(() => of(failure)),
          refreshOn(this.updates()),
          startWith({ state: 'loading', items: [] as MessageDestination[] }),
        );
      }),
    ),
    { initialValue: { state: 'idle', items: [] as MessageDestination[] } },
  );

  readonly matchingUsers = computed(() => {
    if (!this.canMessage()) return [];
    const query = this.searchValue().trim();
    const rows = this.contacts().filter(
      (chat) =>
        chat.id !== this.users.getId() &&
        chat.info.user &&
        UserStatic.filter(chat.info.user, query),
    );
    return query
      ? rows.sort((a, b) =>
          UserStatic.compareForSearch(a.info.user, b.info.user, query),
        )
      : rows;
  });

  readonly sections = computed(() => {
    const term = this.searchValue().trim().toLocaleLowerCase();
    const recent = this.tasks().filter(
      (chat) => !term || chat.info.name?.toLocaleLowerCase().includes(term),
    );
    const rank = (chat: MessageDestination) =>
      chat.unreadCount.value ? 0 : chat.pulseCount.value ? 1 : 2;
    recent.sort((a, b) => rank(a) - rank(b));
    const ids = new Set(recent.map((d) => d.id));
    const users = this.matchingUsers();
    return [
      { title: 'messaging.tasks', items: recent },
      {
        title: 'messaging.quick-search-tasks',
        items: this.search().items.filter((d) => !ids.has(d.id)),
      },
      {
        title: 'messaging.users',
        items: this.expanded() ? users : users.slice(0, this.maxUsers),
      },
    ].filter((group) => group.items.length);
  });

  searchChange(text: string) {
    this.searchValue.set(text ?? '');
    this.searchRequests.next(this.searchValue().trim());
  }
}
