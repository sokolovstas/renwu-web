import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  Container,
  Issue,
  RwDataService,
  Team,
  WEEK_MS,
  isoDay,
  monday,
  injectIssueUpdates,
  refreshOn,
} from '@renwu/core';
import {
  catchError,
  distinctUntilChanged,
  defer,
  from,
  map,
  mergeMap,
  of,
  switchMap,
  tap,
  throwIfEmpty,
  toArray,
} from 'rxjs';
import {
  collectHours,
  weeklyPlan,
  weeklyActual,
  WeeklyLogs,
} from './participation';

@Component({
  selector: 'renwu-projects-participation',
  standalone: true,
  imports: [TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './participation.component.html',
  styleUrl: './participation.component.scss',
})
export class ParticipationComponent {
  private readonly api = inject(RwDataService);
  private readonly updates = injectIssueUpdates();
  readonly project = input.required<Container>();
  readonly members = input.required<Team[]>();
  readonly actual = signal(false);
  readonly today = monday(Date.now());
  readonly start = signal(this.today);
  readonly weeks = computed(() =>
    Array.from({ length: 8 }, (_, i) => this.start() + i * WEEK_MS),
  );
  readonly isoDay = isoDay;
  private readonly refresh = signal(0);
  private readonly source = computed(() =>
    JSON.stringify([
      this.project().id,
      this.members()
        .map((m) => m.user.id)
        .sort(),
      this.refresh(),
    ]),
  );
  private readonly request = computed(() =>
    this.actual() && this.members().length ? this.source() : null,
  );

  // Load on demand, cancel on navigation, and aggregate each response immediately.
  // Keep the full issue list out of the chart and never show partial denominators.
  readonly history = toSignal(
    toObservable(this.request).pipe(
      distinctUntilChanged(),
      switchMap((key) => {
        if (!key) return of(null);
        const project = this.project().id;
        const ids = new Set(this.members().map((m) => m.user.id));
        // The denominator includes hours in other projects. Discard the
        // previous aggregation for each refresh and keep the chart mounted.
        return defer(() => {
          const totals: WeeklyLogs = new Map();
          return this.api.getContainers().pipe(
            throwIfEmpty(),
            switchMap((containers) =>
              from(
                new Set([
                  project,
                  ...containers.map((c) => c.id).filter(Boolean),
                ]),
              ),
            ),
            mergeMap(
              (id) =>
                this.api
                  .sendToAPI<
                    Issue[]
                  >('get', '/container/' + encodeURIComponent(id) + '/issues', { 'time_logs.author._id': [...ids].join(',') }, true)
                  .pipe(
                    throwIfEmpty(),
                    tap((issues) =>
                      collectHours(totals, issues ?? [], ids, id === project),
                    ),
                    map(() => id),
                  ),
              3,
            ),
            toArray(),
            map(() => ({ key, totals })),
            catchError(() => of({ key, totals: null as WeeklyLogs })),
          );
        }).pipe(refreshOn(this.updates(['*'], 1500)));
      }),
    ),
  );
  readonly rows = computed(() => {
    const logs = this.history()?.totals;
    return this.members().map((member) => ({
      user: member.user,
      cells: this.weeks().map((week) => {
        const logged = logs && weeklyActual(logs, member.user.id, week);
        const value = this.actual()
          ? (logged?.percent ?? null)
          : weeklyPlan(member, week);
        return { week, value, logged };
      }),
    }));
  });
  readonly empty = computed(() =>
    this.rows().every((row) => row.cells.every((cell) => cell.value === null)),
  );
  shift(direction: number) {
    this.start.update((start) => start + direction * 8 * WEEK_MS);
  }
  jump(value: string) {
    const date = Date.parse(value);
    if (Number.isFinite(date)) this.start.set(monday(date));
  }
  now() {
    this.start.set(this.today - (this.actual() ? 7 : 0) * WEEK_MS);
  }
  mode(actual: boolean) {
    if (this.actual() === actual) return;
    const atToday = this.weeks().includes(this.today);
    this.actual.set(actual);
    if (atToday) this.now();
  }
  reload() {
    this.refresh.update((n) => n + 1);
  }
  isCurrent() {
    return this.history()?.key === this.request();
  }
}
