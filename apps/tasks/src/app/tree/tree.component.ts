import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageComponent, RwTaskBlockComponent } from '@renwu/app-ui';
import { RwButtonComponent } from '@renwu/components';
import {
  Container,
  injectIssueUpdates,
  refreshOn,
  Issue,
  OQLParseListener,
  QueryBuilderComponent,
  RwDataService,
} from '@renwu/core';
import {
  Subject,
  catchError,
  combineLatest,
  distinctUntilChanged,
  defer,
  from,
  map,
  mergeMap,
  of,
  startWith,
  switchMap,
  throwIfEmpty,
  toArray,
  tap,
} from 'rxjs';
import { buildTreeRows, visibleTreeRows } from './tree-rows';

const personalQuery = 'assignee = $me closed = false';

@Component({
  selector: 'renwu-tasks-tree',
  standalone: true,
  imports: [
    RwButtonComponent,
    RwPageComponent,
    RwTaskBlockComponent,
    QueryBuilderComponent,
    TranslocoPipe,
    RouterLink,
  ],
  templateUrl: './tree.component.html',
  styleUrl: './tree.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TreeComponent {
  private readonly data = inject(RwDataService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly query = signal('');
  protected readonly reload = new Subject<void>();
  protected readonly state = signal<'loading' | 'failed' | 'ready' | 'invalid'>(
    'loading',
  );
  protected readonly collapsed = signal(new Set<string>());
  protected readonly pageSize = 100;
  protected readonly limit = signal(this.pageSize);

  private readonly updates = injectIssueUpdates();
  private readonly filters = this.route.queryParamMap.pipe(
    map((p) => ({ q: p.get('q'), hash: p.get('query_hash') })),
    distinctUntilChanged((a, b) => a.q === b.q && a.hash === b.hash),
  );

  private readonly projects = toSignal(
    combineLatest([this.filters, this.reload.pipe(startWith(undefined))]).pipe(
      switchMap(([{ q, hash }]) => {
        this.state.set('loading');
        const filter =
          hash && q === null
            ? this.data
                .getSearchQuery(hash)
                .pipe(map((record) => record?.query_string))
            : of(q ?? personalQuery);
        return filter.pipe(
          throwIfEmpty(),
          catchError((error) => {
            this.query.set('');
            throw error;
          }),
          switchMap((value) => {
            if (typeof value !== 'string') throw new Error('Missing filter');
            const query = value.trim();
            if (query !== this.query()) {
              this.collapsed.set(new Set());
              this.limit.set(this.pageSize);
            }
            this.query.set(query);
            if (!query || new OQLParseListener(query).errors.length) {
              this.state.set('invalid');
              return of([]);
            }
            return defer(() => this.load(query)).pipe(
              throwIfEmpty(),
              tap(() => this.state.set('ready')),
              catchError(() => {
                this.state.set('failed');
                return of([]);
              }),
              refreshOn(this.updates()),
            );
          }),
          catchError(() => {
            this.state.set('failed');
            return of([]);
          }),
        );
      }),
    ),
    { initialValue: [] },
  );
  protected readonly unavailable = computed(() =>
    this.projects()
      .filter((p) => p.failed)
      .map((p) => p.container.key),
  );
  private readonly rows = computed(() =>
    this.projects().flatMap((project) => project.rows),
  );
  protected readonly count = computed(
    () => this.rows().filter((r) => r.issue).length,
  );
  protected readonly canCollapse = computed(() =>
    this.rows().some((row) => row.branch && !this.collapsed().has(row.id)),
  );
  protected readonly visible = computed(() =>
    visibleTreeRows(this.rows(), this.collapsed()),
  );
  protected readonly page = computed(() =>
    this.visible().slice(0, this.limit()),
  );

  private load(query: string) {
    return this.data.getContainers({ archived: false }).pipe(
      switchMap((containers) => {
        // Only a single, exact project filter can safely skip other projects.
        const project = /^(?:project|container)\s*=\s*"?([\w-]+)"?$/i.exec(
          query,
        )?.[1];
        const projects = (containers ?? []).filter((c) => c.id && !c.archived);
        const exact = project && projects.find((c) => c.key === project);
        const active = exact ? [exact] : projects;
        return from(active).pipe(
          mergeMap(
            (container, index) => this.loadProject(container, query, index),
            4,
          ),
          toArray(),
          map((parts) => parts.sort((a, b) => a.index - b.index)),
        );
      }),
    );
  }

  private loadProject(container: Container, query: string, index: number) {
    return this.data
      .getContainerIssueTreeGrouped(container.id, 'none', {
        hierarchy: 'subtasks',
        sort: 'sort_user',
        q: query,
      })
      .pipe(
        throwIfEmpty(),
        map((groups) => {
          const roots: Issue[] = (groups ?? []).flatMap(
            (group) => group.issues ?? [],
          );
          return {
            container,
            index,
            failed: false,
            rows: buildTreeRows(container, roots),
          };
        }),
        catchError(() => of({ container, index, failed: true, rows: [] })),
      );
  }

  protected updateQuery(value: string): void {
    const q = value.trim();
    const params = this.route.snapshot.queryParamMap;
    if (params.get('q') === q && !params.has('query_hash')) {
      this.reload.next();
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q, query_hash: null, container_key: null },
      queryParamsHandling: 'merge',
      preserveFragment: true,
    });
  }

  protected restoreDefault(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: null, query_hash: null, container_key: null },
      queryParamsHandling: 'merge',
      preserveFragment: true,
    });
  }

  protected toggle(id: string): void {
    const closed = new Set(this.collapsed());
    if (closed.has(id)) closed.delete(id);
    else closed.add(id);
    this.collapsed.set(closed);
  }

  protected toggleAll(): void {
    this.collapsed.set(
      this.canCollapse()
        ? new Set(
            this.rows()
              .filter((row) => row.branch)
              .map((row) => row.id),
          )
        : new Set(),
    );
  }
  protected more(): void {
    this.limit.update((n) => n + this.pageSize);
  }
}
