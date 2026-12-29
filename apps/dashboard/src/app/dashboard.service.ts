import { Injectable, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import {
  Dashboard,
  ResponseOk,
  RwDataService,
  RwUserService,
} from '@renwu/core';
import {
  EMPTY,
  Observable,
  Subject,
  catchError,
  concatMap,
  finalize,
  map,
  of,
  shareReplay,
  switchMap,
  tap,
  throwIfEmpty,
} from 'rxjs';
import { defaultWidgets } from './dashboard.defaults';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private dataService = inject(RwDataService);
  private userService = inject(RwUserService);
  private transloco = inject(TranslocoService);

  dashboards = signal<Dashboard[]>([]);
  activeId = signal<string | null>(null);

  private listing?: Observable<Dashboard[]>;
  private queue = new Subject<Dashboard>();
  private pending = new Map<string, Dashboard>();
  readonly saveState = signal<Record<string, 'saving' | 'error' | 'saved'>>({});

  constructor() {
    // Route changes must not cancel writes. Skip superseded snapshots still waiting in the queue.
    this.queue
      .pipe(
        concatMap((dashboard) => {
          const id = dashboard.id;
          if (this.pending.get(id) !== dashboard) return EMPTY;
          return this.dataService.saveDashboard(dashboard).pipe(
            throwIfEmpty(),
            tap((saved) => {
              if (this.pending.get(id) !== dashboard) return;
              this.pending.delete(id);
              this.upsertLocal(saved);
              this.saveState.update((state) => ({ ...state, [id]: 'saved' }));
            }),
            catchError(() => {
              if (this.pending.get(id) === dashboard)
                this.saveState.update((state) => ({ ...state, [id]: 'error' }));
              return EMPTY;
            }),
          );
        }),
      )
      .subscribe();
  }

  persist(dashboard: Dashboard) {
    if (!dashboard.id || !this.isOwner(dashboard)) return;
    this.pending.set(dashboard.id, dashboard);
    this.upsertLocal(dashboard);
    this.saveState.update((state) => ({ ...state, [dashboard.id]: 'saving' }));
    this.queue.next(dashboard);
  }

  currentUserId(): string {
    return this.userService.currentUserValue?.id || '';
  }

  isOwner(dashboard: Dashboard | null | undefined): boolean {
    const uid = this.currentUserId();
    return !!dashboard && !!uid && dashboard.author_id === uid;
  }

  loadAll(): Observable<Dashboard[]> {
    return (this.listing ??= this.dataService.getDashboards().pipe(
      map((list) =>
        (list || []).map((item) => this.pending.get(item.id) ?? item),
      ),
      tap((list) => this.dashboards.set(list)),
      finalize(() => (this.listing = undefined)),
      shareReplay({ bufferSize: 1, refCount: true }),
    ));
  }

  get(id: string): Observable<Dashboard> {
    const pending = this.pending.get(id);
    if (pending) return of(pending);
    return this.dataService
      .getDashboard(id)
      .pipe(tap((dashboard) => this.upsertLocal(dashboard)));
  }

  /** First owned dashboard, or create one from profile leftovers / defaults. */
  ensureMine(): Observable<Dashboard> {
    return this.loadAll().pipe(
      switchMap((list) => {
        const mine = list.find((d) => this.isOwner(d));
        if (mine) {
          return of(mine);
        }
        return this.create({
          title: this.transloco.translate('dashboard.my-day'),
          shared: false,
          widgets: defaultWidgets(),
        });
      }),
    );
  }

  create(partial: Partial<Dashboard> = {}): Observable<Dashboard> {
    const dashboard: Dashboard = {
      title:
        partial.title || this.transloco.translate('dashboard.new-dashboard'),
      shared: !!partial.shared,
      widgets: partial.widgets?.length ? partial.widgets : defaultWidgets(),
    };
    return this.dataService
      .addDashboard(dashboard)
      .pipe(tap((created) => this.upsertLocal(created)));
  }

  delete(id: string): Observable<ResponseOk> {
    return this.dataService.deleteDashboard(id).pipe(
      throwIfEmpty(),
      tap(() => {
        this.pending.delete(id);
        this.saveState.update((state) => {
          const next = { ...state };
          delete next[id];
          return next;
        });
        if (this.activeId() === id) this.activeId.set(null);
        this.dashboards.set(this.dashboards().filter((d) => d.id !== id));
      }),
    );
  }

  private upsertLocal(dashboard: Dashboard): void {
    const list = this.dashboards();
    const index = list.findIndex((d) => d.id === dashboard.id);
    if (index >= 0) {
      const next = [...list];
      next[index] = dashboard;
      this.dashboards.set(next);
      return;
    }
    this.dashboards.set([...list, dashboard]);
  }
}
