import { AsyncPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ISelectItem,
  RwButtonComponent,
  RwCheckboxComponent,
  RwTooltipDirective,
  RwSelectComponent,
  SelectModelBase,
} from '@renwu/components';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  inject,
  signal,
  viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { RwSidebarButtonComponent, RwSidebarService } from '@renwu/app-ui';
import {
  BoardGroup,
  BoardGroupComponent,
  BoardGroupsCardType,
  BoardGroupsCardView,
  BoardGroupsConfig,
  BoardGroupsConfigOverride,
  BoardScrollDirective,
  BoardSettings,
  BoardSettingsComponent,
  RwBoardService,
  RwGroupService,
} from '@renwu/board';
import {
  BoardBucketColumnRequest,
  BoardBucketsResponse,
  Issue,
  ListOptions,
  QueryBuilderComponent,
  RwDataService,
  RwContainerService,
  RwSearchService,
  RwUserService,
  injectIssueUpdates,
  refreshOn,
} from '@renwu/core';
import {
  BehaviorSubject,
  combineLatest,
  defer,
  catchError,
  EMPTY,
  distinctUntilChanged,
  forkJoin,
  map,
  merge,
  of,
  shareReplay,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

type BucketLevel = { depth: number; columns: BoardBucketColumnRequest[] };

function bucketLevels(config: BoardGroupsConfig): BucketLevel[] {
  return config.groups.flatMap((group, depth) =>
    group.field.id === 'status-buckets' && group.statusColumns.length
      ? [
          {
            depth,
            columns: group.statusColumns.map(({ id, query }) => ({
              id,
              query: query || '',
            })),
          },
        ]
      : [],
  );
}

/** Board UI selection flag (legacy pattern; not persisted on the server). */
type IssueBoardUi = Issue & { __is_selected?: boolean };

@Component({
  selector: 'renwu-boards-board',
  standalone: true,
  imports: [
    RwSidebarButtonComponent,
    BoardScrollDirective,
    BoardGroupComponent,
    BoardSettingsComponent,
    AsyncPipe,
    FormsModule,
    RwCheckboxComponent,
    QueryBuilderComponent,
    RwSelectComponent,
    RwButtonComponent,
    RwTooltipDirective,
    TranslocoPipe,
  ],
  templateUrl: './board.component.html',
  styleUrl: './board.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BoardComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cd = inject(ChangeDetectorRef);

  readonly boardService = inject(RwBoardService);
  readonly groupService = inject(RwGroupService);
  private readonly dataService = inject(RwDataService);
  private readonly searchService = inject(RwSearchService);
  private readonly containerService = inject(RwContainerService);
  private readonly updates = injectIssueUpdates();
  readonly sidebarService = inject(RwSidebarService);
  private readonly userService = inject(RwUserService);

  private readonly refreshTasks$ = new Subject<void>();

  readonly showSettings = signal(false);
  readonly filters = ['open', 'my', 'unassigned', 'all'] as const;

  readonly routeBoardId$ = this.route.paramMap.pipe(
    map((p) => p.get('id')),
    distinctUntilChanged(),
  );

  readonly board$ = this.routeBoardId$.pipe(
    tap(() => {
      this.showSettings.set(false);
      this.previewBoard$.next(null);
      this.resetDisplayOverride();
    }),
    switchMap((id) => this.boardService.getBoard(id)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  /** Live config while board settings are edited; otherwise null. */
  readonly previewBoard$ = new BehaviorSubject<BoardGroupsConfig | null>(null);
  readonly viewOverride$ = new BehaviorSubject<BoardGroupsConfigOverride>(
    new BoardGroupsConfigOverride(),
  );

  readonly selectedIssues = signal<IssueBoardUi[]>([]);
  readonly queryString$ = this.searchService.listOptions.pipe(
    map((o) => o.queryString || ''),
    distinctUntilChanged(),
  );

  readonly boardViewModel = this.createSingleModel(
    BoardSettings.issueViews.map((v) => ({ id: v.id, label: v.label })),
  );
  readonly boardTypeModel = this.createSingleModel(
    BoardSettings.cardType.map((t) => ({ id: t.id, label: t.label })),
  );

  readonly listOptions$ = merge(
    this.searchService.listOptions.pipe(
      map(({ queryString, hash }) => ({ queryString, hash })),
      distinctUntilChanged(
        (a, b) => a.queryString === b.queryString && a.hash === b.hash,
      ),
    ),
    this.refreshTasks$.pipe(
      map(() => this.searchService.listOptions.getValue()),
    ),
  );

  readonly effectiveBoard$ = combineLatest([
    this.board$,
    this.previewBoard$,
    this.viewOverride$,
  ]).pipe(
    map(([b, preview, override]) => {
      const config = (preview ?? b).clone();
      config.view = override.view ?? config.view;
      config.type = override.type ?? config.type;
      config.hideParents = override.hideParents ?? config.hideParents;
      return config;
    }),
    tap((config) => this.syncDisplayModels(config)),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  // Only changes to column predicates, the search or the board itself require a new request.
  readonly boardData$ = combineLatest([
    this.effectiveBoard$.pipe(
      map((config) => ({ id: config.id, levels: bucketLevels(config) })),
      distinctUntilChanged(
        (a, b) =>
          a.id === b.id &&
          JSON.stringify(a.levels) === JSON.stringify(b.levels),
      ),
    ),
    this.listOptions$,
  ]).pipe(
    tap(() => this.clearSelection()),
    switchMap(([{ levels }, options]) =>
      defer(() => this.loadBoardData(levels, options)).pipe(
        // Keep the last successful board through a transient API error.
        catchError(() => EMPTY),
        refreshOn(this.updates()),
        tap(({ issues }) => this.restoreSelection(issues)),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly rootGroup$ = combineLatest([
    this.boardData$,
    this.containerService.containers,
  ]).pipe(
    switchMap(([data, containers]) => {
      const cid =
        data.issues.find((i) => i.container?.id)?.container?.id ??
        containers[0]?.id ??
        null;
      return cid
        ? this.groupService
            .loadDictionaries(cid, data.issues)
            .pipe(map(() => data))
        : of(data);
    }),
    switchMap((data) =>
      this.effectiveBoard$.pipe(
        switchMap((config) => {
          if (config.hideParents && this.selectedIssues().some((i) => i.have_childs)) {
            this.clearSelection();
          }
          return this.groupService.group(data.issues, config, data.buckets);
        }),
      ),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly taskCount$ = this.rootGroup$.pipe(
    map((root) => root.items.length),
    distinctUntilChanged(),
  );

  private readonly groupCmps = viewChildren(BoardGroupComponent);

  constructor() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => {
        const queryHash = params.get('query_hash');
        if (queryHash) {
          const options = new ListOptions();
          options.hash = queryHash;
          this.searchService.setListOptions(options);
          return;
        }
        this.searchService.setListOptions(new ListOptions('closed="false"'));
      });
  }

  private restoreSelection(issues: IssueBoardUi[]): void {
    const ids = new Set(this.selectedIssues().map((item) => item.id));
    if (!ids.size) return;
    const selected = issues.filter((item) => item.id && ids.has(item.id));
    for (const item of selected) item.__is_selected = true;
    this.selectedIssues.set(selected);
  }

  private loadBoardData(
    levels: BucketLevel[],
    options: Pick<ListOptions, 'queryString' | 'hash'>,
  ) {
    const query = options.queryString || (options.hash ? '' : 'closed="false"');
    if (levels.length) {
      return forkJoin(
        levels.map(({ depth, columns }) =>
          this.dataService
            .getBoardBuckets({
              query,
              query_hash: query ? undefined : options.hash,
              columns,
              page_size: 99999,
            })
            .pipe(map((response) => [depth, response] as const)),
        ),
      ).pipe(
        map((results) => ({
          issues: results[0][1].issues ?? [],
          buckets: new Map<number, BoardBucketsResponse>(results),
        })),
      );
    }
    return this.searchService.search(query, '', options.hash).pipe(
      map((tasks) => ({
        issues: tasks.issues ?? [],
        buckets: new Map<number, BoardBucketsResponse>(),
      })),
    );
  }

  toggleSettings(): void {
    const next = !this.showSettings();
    this.showSettings.set(next);
    if (!next) {
      this.previewBoard$.next(null);
    }
    this.cd.markForCheck();
  }

  resetDisplayOverride(): void {
    this.viewOverride$.next(new BoardGroupsConfigOverride());
  }

  onSettingsUpdateGrouping(cfg: BoardGroupsConfig): void {
    const { view, type, hideParents } = this.viewOverride$.value;
    if (view || type || hideParents != null) this.resetDisplayOverride();
    this.previewBoard$.next(cfg);
    this.cd.markForCheck();
  }

  onReloadBoards(): void {
    this.previewBoard$.next(null);
    this.showSettings.set(false);
    void this.router.navigate(['..'], { relativeTo: this.route });
  }

  onSelected(event: {
    group: BoardGroup;
    issue: IssueBoardUi;
    all?: boolean;
  }): void {
    const issues: IssueBoardUi[] = event.all
      ? event.group.items
      : [event.issue];
    const value = !issues.every((issue) => issue.__is_selected);
    const selected = new Set(this.selectedIssues());
    for (const issue of issues) {
      issue.__is_selected = value;
      if (value) selected.add(issue);
      else selected.delete(issue);
    }
    this.selectedIssues.set([...selected]);
    this.markGroupTreeForCheck();
  }

  clearSelection(): void {
    if (!this.selectedIssues().length) return;
    for (const issue of this.selectedIssues()) issue.__is_selected = false;
    this.selectedIssues.set([]);
    this.markGroupTreeForCheck();
  }

  onLeafOnlyChanged(hideParents: boolean, saved: boolean): void {
    this.patchDisplayOverride({
      hideParents: hideParents === !!saved ? undefined : hideParents,
    });
  }

  onBoardViewOverrideChanged(items: ISelectItem<unknown>[]): void {
    const id = items?.[0]?.id as string;
    const view = BoardSettings.issueViews.find((v) => v.id === id);
    this.patchDisplayOverride({ view });
  }

  onBoardTypeOverrideChanged(items: ISelectItem<unknown>[]): void {
    const id = items?.[0]?.id as string;
    const type = BoardSettings.cardType.find((t) => t.id === id);
    this.patchDisplayOverride({ type });
  }

  updateQuery(value: string): void {
    this.searchService.updateQuery(value || 'closed="false"');
    const hash = this.searchService.listOptions.getValue().hash;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: hash ? { query_hash: hash } : {},
      replaceUrl: true,
    });
  }

  filterQuery(filter: (typeof this.filters)[number]): string {
    switch (filter) {
      case 'all':
        return 'closed="false" or closed="true"';
      case 'my': {
        const username = this.userService.getUsername();
        return username ? `closed="false" and assignee="${username}"` : '';
      }
      case 'unassigned':
        return 'closed="false" and assignee=""';
      case 'open':
        return 'closed="false"';
    }
  }

  onAddTask(group: BoardGroup): void {
    const draftIssue: Issue = { ...this.getIssuePatchFromGroup(group), id: 'new' };
    // Prefer an explicit project axis. Never pick an arbitrary project on
    // mixed boards, even when the clicked cell currently contains one issue.
    let root = group;
    while (root.parent) root = root.parent;
    const project = root.items[0]?.container;
    if (
      !draftIssue.container &&
      project?.id &&
      root.items.every((item) => item.container?.id === project.id)
    ) {
      draftIssue.container = project;
    }
    void this.router.navigate([{ outlets: { section: ['task', 'new'] } }], {
      queryParamsHandling: 'preserve',
      state: { draftIssue },
    });
  }

  onOpenIssue(issue: Issue): void {
    this.sidebarService.currentTask.next(issue);
  }

  onIssueDropped(event: { issueId: string; targetGroup: BoardGroup }): void {
    const patch = this.getIssuePatchFromGroup(event.targetGroup);
    // A project axis is a creation default, not a cross-project move.
    delete patch.container;
    if (!Object.keys(patch).length) return;
    const selected = this.selectedIssues();
    const draggedSelected = selected.some(
      (issue) => issue.id === event.issueId,
    );
    const ids =
      draggedSelected && selected.length > 0
        ? new Set(selected.map((issue) => issue.id).filter((id) => !!id))
        : new Set(event.issueId ? [event.issueId] : []);
    const requests = Array.from(ids).map((id) =>
      this.dataService.saveIssue(id, patch),
    );
    if (requests.length === 0) {
      return;
    }
    forkJoin(requests).subscribe(() => {
      this.clearSelection();
      this.refreshTasks$.next();
    });
  }

  private markGroupTreeForCheck(): void {
    for (const g of this.groupCmps()) {
      g.markForCheck();
    }
  }

  private patchDisplayOverride(patch: {
    hideParents?: boolean;
    view?: BoardGroupsCardView;
    type?: BoardGroupsCardType;
  }): void {
    const next = {
      ...this.viewOverride$.getValue(),
      ...patch,
    } as BoardGroupsConfigOverride;
    this.viewOverride$.next(next);
  }

  private syncDisplayModels(config: BoardGroupsConfig): void {
    void this.boardViewModel.setData(config.view?.id);
    void this.boardTypeModel.setData(config.type?.id);
  }

  private createSingleModel(
    staticData: ISelectItem<string>[],
  ): SelectModelBase<string> {
    const model = new SelectModelBase<string>();
    model.loadSelected = true;
    model.staticData = staticData;
    return model;
  }

  private getIssuePatchFromGroup(group: BoardGroup): Issue {
    const patch: Issue = {};
    const path: BoardGroup[] = [];
    for (let current = group; current; current = current.parent) {
      path.push(current);
    }
    for (const level of path.reverse()) {
      Object.assign(patch, level.localIssue ?? level.issue);
    }
    if (
      patch.milestones &&
      patch.milestones[0] &&
      patch.milestones[0].id === 'null'
    ) {
      patch.milestones = [];
    }
    if (patch.assignes_calc) {
      patch.assignes = patch.assignes_calc;
      delete patch.assignes_calc;
    }
    return patch;
  }
}
