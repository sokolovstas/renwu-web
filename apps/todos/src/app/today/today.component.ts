import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwTaskBlockComponent } from '@renwu/app-ui';
import { RwButtonComponent } from '@renwu/components';
import { RwDataService, RwUserService, RwWebsocketService } from '@renwu/core';
import {
  Subject,
  auditTime,
  catchError,
  map,
  merge,
  of,
  startWith,
  switchMap,
  throwIfEmpty,
  timer,
} from 'rxjs';
import { todayGroups } from './today-groups';

@Component({
  selector: 'renwu-todos-today',
  standalone: true,
  imports: [RwButtonComponent, RouterLink, RwTaskBlockComponent, TranslocoPipe],
  templateUrl: './today.component.html',
  styleUrl: './today.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TodayComponent {
  private readonly data = inject(RwDataService);
  private readonly users = inject(RwUserService);
  private readonly clock = toSignal(
    timer(0, 60000).pipe(map(() => new Date())),
    { initialValue: new Date() },
  );
  private readonly language = toSignal(inject(TranslocoService).langChanges$);
  private readonly user = toSignal(this.users.currentUser, {
    requireSync: true,
  });
  private readonly timezone = computed(() =>
    this.users.getTimeZone(this.user()),
  );
  protected readonly dayLabel = computed(() =>
    new Intl.DateTimeFormat(this.language(), {
      day: 'numeric',
      month: 'long',
      weekday: 'long',
      timeZone: this.timezone(),
    }).format(this.clock()),
  );
  protected readonly refresh = new Subject<void>();
  private readonly changed = inject(RwWebsocketService)
    .onIssueEvent()
    .pipe(auditTime(500));
  protected readonly state = signal<'loading' | 'ready' | 'failed'>('loading');
  private readonly tasks = toSignal(
    merge(this.refresh, this.changed).pipe(
      startWith(undefined),
      switchMap(() => {
        this.state.set('loading');
        return this.data.getUserTasks('todo').pipe(
          throwIfEmpty(),
          map((list) => list ?? []),
          catchError(() => of(null)),
        );
      }),
      map((items) => {
        this.state.set(items === null ? 'failed' : 'ready');
        return items ?? [];
      }),
    ),
    { initialValue: [] },
  );
  protected readonly groups = computed(() =>
    todayGroups(this.tasks(), this.clock(), this.timezone()),
  );
}
