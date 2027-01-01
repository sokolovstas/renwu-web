import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  Renderer2,
  Type,
  ViewChild,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  RwPageWithSidebarComponent,
  RwSidebarButtonComponent,
  RwSidebarService,
} from '@renwu/app-ui';
import { RwButtonComponent, RwScrollToolbar, RwTooltipDirective } from '@renwu/components';
import {
  AvatarComponent,
  Container,
  Issue,
  IssueGroup,
  IssueLinks,
  ListOptions,
  Milestone,
  OQLParseListener,
  QueryBuilderComponent,
  RwDataService,
  RwIssueDateTimeService,
  RwIssueService,
  RwQueryBuilderService,
  RwSearchService,
  RwShortcutService,
  RwUserService,
  injectIssueUpdates,
  TimelineService as CoreTimelineService,
  User,
  UserCardComponent,
  UserD,
  UserWorkload,
} from '@renwu/core';
import {
  catchError,
  defaultIfEmpty,
  throwIfEmpty,
  distinctUntilChanged,
  filter,
  forkJoin,
  map,
  merge,
  of,
  skip,
  switchMap,
} from 'rxjs';
import { timelineIssueBarStart } from './graph/timeline-bar-dates';
import { TimelineItemComponent } from './graph/timeline-item.component';
import { TimelineLinkComponent } from './graph/timeline-link.component';
import { TimelineParentScopeComponent } from './graph/timeline-parent-scope.component';
import { buildTimelineParentScopeLayouts } from './graph/parent-scope-layout';
import { timelineTableLayout } from './table/table-layout';
import { clampTimelinePan } from './canvas-pan';
import { addMonthsUtc, parseUtcLike, unixSeconds } from './date-helpers';
import { resolveTimelineContainers } from './timeline-container';
import {
  TimelineCreateDirection,
  timelineIssueToLink,
} from './issue-to-link';
import {
  IssueTreeRoot,
  TimelineIssue,
  TimelineLink,
} from './models/timeline-issue.model';
import { TimelineSettings } from './models/timeline-settings.model';
import { TimelineRoadmapComponent } from './roadmap/timeline-roadmap.component';
import {
  milestoneBarGeometry,
  milestoneSelectPayload,
} from './roadmap/milestone-select-helpers';
import {
  countVisibleTimelineRows,
  flattenVisibleTimelinePreorder,
} from './row-striping';
import { TimelineRulerComponent } from './ruler/timeline-ruler.component';
import { TimelineScaleComponent } from './scale/timeline-scale.component';
import { TimelineDataService } from './services/timeline-data.service';
import {
  TIMELINE_TWO_LINE_HEIGHT_PX,
  TimelineSettingsService,
  timelineTableFontSizePx,
} from './services/timeline-settings.service';
import { TimelineStateService } from './services/timeline-state.service';
import {
  TimelineHolderDirective,
  TimelinePanDelta,
  TimelinePinch,
} from './shared/directives/timeline-holder.directive';
import {
  collectTimelineIssueKeys,
  measureTimelineKeyColumnWidthPx,
} from './table/timeline-key-column-width';
import { TimelineTableItemComponent } from './table/timeline-table-item.component';
import { unixSecondsVirtual } from './virtual-hours';
import { WorkloadUserComponent } from './workload/workload-user.component';

interface PinchOrigin {
  settings: TimelineSettings;
  focusOffset: number;
}

type SelectedMilestone = { id: string; offset: number; due: boolean } | null;

export interface TimelineLinkLayout {
  link: TimelineLink;
  issueRowIndex: number;
  linkRowIndex: number;
}

export interface TimelineWorkforceRow {
  user: UserD;
  workload: UserWorkload | null;
}

@Component({
  selector: 'renwu-timeline-timeline',
  standalone: true,
  templateUrl: './timeline.component.html',
  styleUrl: './timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    TimelineDataService,
    TimelineSettingsService,
    TimelineStateService,
    RwSearchService,
    RwQueryBuilderService,
  ],
  imports: [
    NgTemplateOutlet,
    RwPageWithSidebarComponent,
    RwSidebarButtonComponent,
    QueryBuilderComponent,
    TimelineScaleComponent,
    TimelineRulerComponent,
    TimelineTableItemComponent,
    TimelineItemComponent,
    TimelineLinkComponent,
    TimelineParentScopeComponent,
    TimelineRoadmapComponent,
    WorkloadUserComponent,
    TimelineHolderDirective,
    TranslocoPipe,
    AvatarComponent,
    RwButtonComponent,
    RwTooltipDirective,
  ],
})
export class TimelineComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly userService = inject(RwUserService);
  private readonly translocoService = inject(TranslocoService);
  protected readonly locale = toSignal(this.translocoService.langChanges$, {
    initialValue: this.translocoService.getActiveLang(),
  });
  private readonly searchService = inject(RwSearchService);
  private readonly rwDataService = inject(RwDataService);
  private readonly issueService = inject(RwIssueService);
  private readonly updates = injectIssueUpdates();
  private readonly shortcutService = inject(RwShortcutService);
  private readonly settingsService = inject(TimelineSettingsService);
  private readonly dataService = inject(TimelineDataService);
  private readonly coreTimelineService = inject(CoreTimelineService);
  private readonly stateService = inject(TimelineStateService);
  private readonly sidebarService = inject(RwSidebarService);
  private readonly renderer = inject(Renderer2);
  private readonly injector = inject(Injector);
  private readonly issueDateTimeSvc = inject(RwIssueDateTimeService);

  /** `true` = linear 24h calendar axis; `false` = compressed 8h workday mapping (see `IssueDateTime`). */
  protected readonly hours24InDay = signal(
    this.issueDateTimeSvc.issueDateTime.hours24InDay,
  );

  private readonly currentUser = toSignal(this.userService.currentUser, {
    initialValue: this.userService.currentUserValue,
  });

  /** Personal/RW timeline (`/timeline/RW/...`); container timeline shows OQL editor. */
  protected readonly isWorkload = toSignal(
    merge(
      of(null),
      this.router.events.pipe(filter((e) => e instanceof NavigationEnd)),
    ).pipe(map(() => /(^|\/)RW(\/|$)/.test(this.router.url))),
    { initialValue: /(^|\/)RW(\/|$)/.test(this.router.url) },
  );

  protected readonly timezone = computed(() => {
    return this.userService.getTimeZone(this.currentUser() ?? undefined) || 'UTC';
  });

  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  protected readonly toolbar = new RwScrollToolbar(() => this.menu().nativeElement);
  protected readonly mobile = this.toolbar.mobile;

  // Keep the original touch layout until the user sets a phone-specific height.
  // The list, chart and row slider all read the same effective value.
  protected readonly settings = computed(() => {
    const saved = this.settingsService.timelineSettings();
    if (!this.mobile()) return saved;
    const height =
      saved.mobileIssueRowHeightPx ??
      Math.max(saved.issueRowHeightPx, TIMELINE_TWO_LINE_HEIGHT_PX);
    return {
      ...saved,
      issueRowHeightPx: height,
      milestoneRowHeightPx: Math.max(saved.milestoneRowHeightPx, 40),
      fontSize: height < TIMELINE_TWO_LINE_HEIGHT_PX ? 13 : timelineTableFontSizePx(height),
    };
  });

  private readonly viewportWidth = signal(0);
  private readonly compactTableOpen = signal(false);
  protected readonly table = computed(() =>
    timelineTableLayout(
      this.viewportWidth(),
      this.settings().tableWidth,
      this.settings().showTable,
      this.compactTableOpen(),
    ),
  );
  protected readonly effectiveTableWidth = computed(() =>
    this.mobile() ? 0 : this.table().width,
  );
  protected readonly tableVisible = computed(() => this.effectiveTableWidth() > 0);
  protected readonly showWorkforce = computed(() => this.settings().showWorkforce);
  protected readonly loadingWorkforce = signal(false);
  protected readonly loadError = signal(false);

  protected readonly taskKeys = computed(() =>
    collectTimelineIssueKeys(this.rootChild().childs),
  );

  /** Key column width so the longest issue key fits at the current table font size. */
  protected readonly keyColumnWidthPx = computed(() =>
    measureTimelineKeyColumnWidthPx(
      this.taskKeys(),
      this.settings().fontSize,
    ),
  );

  protected readonly dateStart = signal<Date>(new Date());
  protected readonly dateEnd = signal<Date>(addMonthsUtc(new Date(), 1));
  /** Cmd/Ctrl held — reveals create-related affordances on bars. */
  protected readonly createModifierHeld = signal(false);
  protected readonly rulerLimit = computed(() => {
    const end = this.dateEnd();
    const scale = this.settings().scale;
    if (scale <= 2500) return addMonthsUtc(end, 6);
    if (scale <= 16500) return addMonthsUtc(end, 12);
    return addMonthsUtc(end, 24);
  });

  protected readonly gridLines = computed(() => {
    const start = this.dateStart();
    const end = this.rulerLimit();
    const scale = this.settings().scale;
    const h24 = this.hours24InDay();
    if (!start || !end || !scale) return [];
    const startU = unixSeconds(start);
    const endU = unixSeconds(end);
    if (endU <= startU) return [];
    const origin = unixSecondsVirtual(start, h24, '');
    const dayPx = 86400 / scale;
    const lines: number[] = [];
    if (dayPx >= 30) {
      const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
      while (unixSeconds(cursor) < endU) {
        lines.push((unixSecondsVirtual(cursor, h24, '') - origin) / scale);
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
    } else if (dayPx >= 3) {
      const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
      const dow = cursor.getUTCDay();
      cursor.setUTCDate(cursor.getUTCDate() - ((dow + 6) % 7));
      while (unixSeconds(cursor) < endU) {
        lines.push((unixSecondsVirtual(cursor, h24, '') - origin) / scale);
        cursor.setUTCDate(cursor.getUTCDate() + 7);
      }
    } else {
      const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
      while (unixSeconds(cursor) < endU) {
        lines.push((unixSecondsVirtual(cursor, h24, '') - origin) / scale);
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    }
    return lines;
  });

  /** Ticks once per minute so the "now" line position updates. */
  private readonly nowClock = signal(0);

  /** Horizontal px from `dateStart` to current time; `null` if now is outside [dateStart, rulerLimit]. */
  protected readonly nowLinePx = computed(() => {
    this.nowClock();
    const start = this.dateStart();
    const end = this.rulerLimit();
    const scale = this.settings().scale;
    const h24 = this.hours24InDay();
    if (!start || !end || !scale) return null;
    const now = new Date();
    const nowCal = unixSeconds(now);
    const startCal = unixSeconds(start);
    const endCal = unixSeconds(end);
    if (nowCal < startCal || nowCal > endCal) return null;
    const origin = unixSecondsVirtual(start, h24, '');
    const nowV = unixSecondsVirtual(now, h24, '');
    return (nowV - origin) / scale;
  });

  protected readonly selectedUsers = signal<User[]>([]);
  protected readonly queryString = signal('');
  protected readonly queryHash = signal(
    this.route.snapshot.queryParamMap.get('query_hash') || '',
  );
  protected readonly selectMilestone = signal<SelectedMilestone>(null);
  protected readonly linesOnly = signal(false);
  protected readonly rootChild = signal<IssueTreeRoot>({
    type: 'root',
    _SHOWCHILDS: true,
    childs: [],
  });
  protected readonly roadmapItems = signal<Milestone[]>([]);

  /** Same width as ruler / graph issue rows (virtual axis length in px). */
  protected readonly timelineTrackWidthPx = computed(() => {
    const start = this.dateStart();
    const end = this.rulerLimit();
    const scale = this.settings().scale;
    const h24 = this.hours24InDay();
    if (!start || !end || !scale) return 0;
    const o = unixSecondsVirtual(start, h24, '');
    const endV = unixSecondsVirtual(end, h24, '');
    return Math.max(0, (endV - o) / scale);
  });

  /** Total height of the milestone strip (`milestones × milestoneRowHeightPx`). */
  protected readonly roadmapBandHeightPx = computed(() => {
    const s = this.settings();
    if (!s.showMilestones) return 0;
    return this.roadmapItems().length * s.milestoneRowHeightPx;
  });

  /** Must match ruler chrome + `--timeline-header-height`. */
  protected readonly headerHeightPx = 41;

  /** Visible issue/group rows + roadmap band (world height for vertical clamp). */
  protected readonly contentHeightPx = computed(() => {
    this.treeRevision();
    const s = this.settings();
    const roots = this.rootChild().childs;
    let rows = 0;
    for (const root of roots || []) {
      rows += countVisibleTimelineRows(root);
    }
    return this.roadmapBandHeightPx() + rows * s.issueRowHeightPx;
  });

  /**
   * Vertical dashed line at the milestone bar’s end (same px as roadmap), from the top of the graph
   * down to the bottom of the last visible row that references this milestone.
   */
  protected readonly milestoneEndMarkers = computed(() => {
    this.treeRevision();
    const s = this.settings();
    if (!s.showMilestones) return [];
    const milestones = this.roadmapItems();
    const roots = this.rootChild().childs;
    if (!milestones.length || !roots?.length) return [];

    const band = this.roadmapBandHeightPx();
    const rowH = s.issueRowHeightPx;
    const dateStart = this.dateStart();
    const scale = s.scale;
    const h24 = this.hours24InDay();

    const flat = flattenVisibleTimelinePreorder(roots);
    const markers: Array<{
      id: string;
      leftPx: number;
      heightPx: number;
      due: boolean;
    }> = [];

    for (const m of milestones) {
      if (!m.id) continue;
      let lastIdx = -1;
      flat.forEach((node, idx) => {
        if (String(node.type) === 'group') return;
        const hit =
          node.milestones?.some((x) => x?.id === m.id) ||
          node.parent_milestones?.some((x) => x?.id === m.id);
        if (hit) lastIdx = idx;
      });
      if (lastIdx < 0) continue;

      const g = milestoneBarGeometry(m, dateStart, scale, h24);
      if (!g) continue;

      markers.push({
        id: m.id,
        leftPx: g.rightPx,
        heightPx: band + (lastIdx + 1) * rowH,
        due: g.due,
      });
    }
    return markers;
  });

  protected readonly loading = signal(false);
  /** One workforce row per unique assignee on the visible timeline tree. */
  protected readonly workforceRows = signal<TimelineWorkforceRow[]>([]);
  protected readonly links = signal<TimelineLink[]>([]);

  /** Bumped when expand/collapse changes visible rows (OnPush refresh). */
  protected readonly treeRevision = signal(0);

  /** Visible row indices for dependency connectors (same preorder as graph rows). */
  protected readonly linksLayout = computed((): TimelineLinkLayout[] => {
    this.treeRevision();
    const links = this.links();
    const roots = this.rootChild().childs;
    if (!links.length || !roots?.length) return [];

    const flat = flattenVisibleTimelinePreorder(roots);
    const rowById = new Map<string, number>();
    flat.forEach((node, index) => {
      if (String(node.type) === 'group') return;
      const id = node.id;
      if (id !== undefined && id !== null && String(id).length > 0) {
        rowById.set(String(id), index);
      }
    });

    const out: TimelineLinkLayout[] = [];
    for (const link of links) {
      const issueId = link.issue?.id;
      const linkedId = link.link?.id;
      if (issueId == null || linkedId == null) continue;
      const issueRowIndex = rowById.get(String(issueId));
      const linkRowIndex = rowById.get(String(linkedId));
      if (issueRowIndex === undefined || linkRowIndex === undefined) continue;
      out.push({ link, issueRowIndex, linkRowIndex });
    }
    return out;
  });

  /** Semi-transparent parent scope boxes on the graph (parent + visible children). */
  protected readonly parentScopeLayouts = computed(() => {
    this.treeRevision();
    const roots = this.rootChild().childs;
    if (!roots?.length) return [];

    const s = this.settings();
    return buildTimelineParentScopeLayouts(roots, {
      dateStart: this.dateStart(),
      scale: s.scale,
      hours24InDay: this.hours24InDay(),
      issueRowHeightPx: s.issueRowHeightPx,
      roadmapBandHeightPx: this.roadmapBandHeightPx(),
    });
  });

  /** Camera offset over the Gantt world (CSS transform, not native scroll). */
  protected readonly panX = signal(0);
  protected readonly panY = signal(0);
  protected readonly worldTransform = computed(
    () => `translate3d(${-this.panX()}px, ${-this.panY()}px, 0)`,
  );
  protected readonly rulerTransform = computed(
    () => `translate3d(${-this.panX()}px, 0, 0)`,
  );
  protected readonly tableTransform = computed(
    () => `translate3d(0, ${-this.panY()}px, 0)`,
  );
  private readonly activeContainers = signal<Container[]>([]);
  protected readonly failedProjects = signal<string[]>([]);
  private readonly pendingReload = signal(false);
  private readonly selectedIssueId = signal<string | null>(null);
  protected readonly highlightedId = computed(() =>
    this.mobile() ? this.selectedIssueId() : this.hoveredIssueId(),
  );
  /** Synced hover highlight between table and graph rows (issue id). */
  protected readonly hoveredIssueId = signal<string | null>(null);
  /** Hovered dependency connector (takes precedence for task dimming). */
  protected readonly hoveredLinkKey = signal<string | null>(null);

  /** Issue ids that stay bright while a link is hovered. */
  protected readonly linkFocusIssueIds = computed((): Set<string> | null => {
    const linkKey = this.hoveredLinkKey();
    if (!linkKey) return null;

    const layout = this.linksLayout().find(
      (entry) => this.linkKeyFor(entry.link) === linkKey,
    );
    if (!layout) return null;

    return new Set([
      String(layout.link.issue.id),
      String(layout.link.link.id),
    ]);
  });

  /** Accent color on hovered link or links of hovered issue. */
  protected readonly highlightedLinkKeys = computed((): Set<string> => {
    const hoveredLink = this.hoveredLinkKey();
    if (hoveredLink) return new Set([hoveredLink]);

    const issueId = this.hoveredIssueId();
    if (!issueId) return new Set<string>();

    const out = new Set<string>();
    for (const layout of this.linksLayout()) {
      const { issue, link } = layout.link;
      const iid = String(issue.id);
      const lid = String(link.id);
      if (iid === issueId || lid === issueId) {
        out.add(this.linkKeyFor(layout.link));
      }
    }
    return out;
  });

  private dragTimeline = false;
  private resizeTableHandle: (() => void) | null = null;
  private resizeTableEndHandle: (() => void) | null = null;
  private prevTableScreenX = 0;
  private pinchOrigin: PinchOrigin | null = null;
  private zoomPersistTimer: ReturnType<typeof setTimeout> | null = null;
  /** Container we last auto-centered on; same container reloads keep the camera. */
  private centeredForScope: string | null = null;
  /** Virtual-unix at graph viewport center — restored after hierarchy/grouping reloads. */
  private preservedCenterVirtual: number | null = null;
  private readonly taskList = viewChild<ElementRef<HTMLDivElement>>('taskList');
  @ViewChild('graphScroll') private graphScroll?: ElementRef<HTMLDivElement>;

  /** Hash we just wrote to the URL. Route echo of this value must not reload. */
  private pushedQueryHash =
    this.route.snapshot.queryParamMap.get('query_hash') || '';

  // Legacy links can still select the initial project for an unfiltered view.
  private readonly routeContainerKey = toSignal(
    this.route.queryParamMap.pipe(
      map((qp) => qp.get('container_key') || ''),
      distinctUntilChanged(),
    ),
    {
      initialValue:
        this.route.snapshot.queryParamMap.get('container_key') || '',
    },
  );

  private readonly routeQueryHash = toSignal(
    this.route.queryParamMap.pipe(
      map((qp) => qp.get('query_hash') || ''),
      distinctUntilChanged(),
    ),
    { initialValue: this.pushedQueryHash },
  );
  private readonly reloadCounter = signal(0);

  constructor() {
    this.issueDateTimeSvc.issueDateTime.show24HoursInDay
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => this.hours24InDay.set(v));

    const syncCreateModifier = (event: KeyboardEvent) => {
      const held = event.metaKey || event.ctrlKey;
      if (this.createModifierHeld() !== held) {
        this.createModifierHeld.set(held);
      }
    };
    const onBlur = () => this.createModifierHeld.set(false);
    window.addEventListener('keydown', syncCreateModifier, true);
    window.addEventListener('keyup', syncCreateModifier, true);
    window.addEventListener('blur', onBlur);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('keydown', syncCreateModifier, true);
      window.removeEventListener('keyup', syncCreateModifier, true);
      window.removeEventListener('blur', onBlur);
    });

    this.route.paramMap
      .pipe(
        map((params) => params.get('id')),
        filter((id): id is string => Boolean(id)),
        switchMap((id) => this.rwDataService.getSearchQuery(id)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((query) => {
        if (!query?.id) return;
        const options = new ListOptions();
        options.hash = query.id;
        options.queryString = query.query_string;
        this.searchService.setListOptions(options);
      });

    // Load persisted settings once the current user is available.
    effect(() => {
      const userId = this.currentUser()?.id;
      this.settingsService.initSettings(userId ?? undefined);
    });

    effect((onCleanup) => {
      const routeContainerKey = this.routeContainerKey();
      const queryHash = this.queryHash();
      const query = this.queryString();
      const grouping = this.settingsService.grouping() || 'none';
      const hierarchy = this.settingsService.hierarchyMode() || 'subtasks';
      const sort = this.settingsService.sortParam() || 'status';
      this.reloadCounter();
      this.loading.set(true);
      this.loadError.set(false);
      const sub = this.dataService
        .loadContainers()
        .pipe(
          map((containers) =>
            resolveTimelineContainers(
              containers || [],
              routeContainerKey,
              query,
            ),
          ),
          switchMap((containers) => {
            this.activeContainers.set(containers);
            const treeFilters = {
              hierarchy,
              sort,
              ...(query ? { q: query } : {}),
              ...(queryHash ? { query_hash: queryHash } : {}),
            };
            return this.dataService.loadProjects(containers, grouping, treeFilters);
          }),
          throwIfEmpty(),
        )
        .subscribe({
          next: ({ groups, milestones, failed }) => {
            this.failedProjects.set(failed);
            const scope = this.activeContainers().map((c) => c.id).join(',');
            const sameContainer = this.centeredForScope === scope;
            if (sameContainer) {
              this.captureCameraCenter();
            }

            const apiGroups = Array.isArray(groups) ? groups : [];
            this.applyServerGroups(apiGroups);
            this.roadmapItems.set(milestones || []);
            const timezone = this.userService.getTimeZone(this.currentUser() ?? undefined) || 'UTC';
            const range = this.coreTimelineService.calcMinMaxDate(
              apiGroups,
              timezone,
            );
            this.links.set(
              this.dataService.parseLinksFromIssues(
                this.rootChild().childs,
                range.issuesMap,
              ) as unknown as TimelineLink[],
            );
            this.dateStart.set(range.dateStart);
            this.dateEnd.set(range.dateEnd);
            this.loading.set(false);
            this.treeRevision.update((v) => v + 1);
            afterNextRender(
              () => {
                requestAnimationFrame(() => {
                  if (!sameContainer) {
                    this.centeredForScope = scope;
                    this.centerNow();
                  } else {
                    this.restoreCameraCenter();
                  }
                });
              },
              { injector: this.injector },
            );
          },
          error: () => {
            this.loading.set(false);
            this.loadError.set(true);
          },
        });
      onCleanup(() => sub.unsubscribe());
    });

    // Load per-assignee workload for everyone present on the current tree.
    effect((onCleanup) => {
      const users = this.showWorkforce()
        ? this.collectWorkforceUsers(this.rootChild().childs || [])
        : [];
      this.loadingWorkforce.set(users.length > 0);
      if (!users.length) {
        this.workforceRows.set([]);
        return;
      }
      const sub = forkJoin(
        users.map((assignee) =>
          this.dataService.loadUserWorkload(assignee.id, {}).pipe(
            defaultIfEmpty(null),
            map(
              (workload): TimelineWorkforceRow => ({
                user: assignee,
                workload,
              }),
            ),
            catchError(() =>
              of<TimelineWorkforceRow>({ user: assignee, workload: null }),
            ),
          ),
        ),
      ).subscribe((rows) => {
        this.workforceRows.set(rows);
        this.loadingWorkforce.set(false);
      });
      onCleanup(() => sub.unsubscribe());
    });

    // Subscribe to the whole filtered scope, even when a project has no rows.
    // A cross-project filter can gain a match in a previously empty project.
    toObservable(this.activeContainers)
      .pipe(
        map((projects) => projects.length === 1 ? projects[0].id : '*'),
        distinctUntilChanged(),
        switchMap((id) => this.updates([id || '*'], 350)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.requestReload());

    const left = this.shortcutService.subscribe('ArrowLeft', () => {
      this.applyPanDelta(-100, 0);
    });
    const right = this.shortcutService.subscribe('ArrowRight', () => {
      this.applyPanDelta(100, 0);
    });
    const up = this.shortcutService.subscribe('ArrowUp', () => {
      this.applyPanDelta(0, -100);
    });
    const down = this.shortcutService.subscribe('ArrowDown', () => {
      this.applyPanDelta(0, 100);
    });
    this.destroyRef.onDestroy(() => {
      left?.unsubscribe();
      right?.unsubscribe();
      up?.unsubscribe();
      down?.unsubscribe();
    });

    effect(() => {
      if (!this.loading() && this.pendingReload()) {
        this.pendingReload.set(false);
        this.reloadCounter.update((v) => v + 1);
      }
    });

    // The shell can also be opened directly on a task in its right outlet.
    afterRenderEffect(() => {
      if (this.mobile() && !this.router.parseUrl(this.router.url).root.children['section']) {
        this.sidebarService.scrollToMain();
      }
    });

    // Native list scrolling and translated chart rows have different viewport
    // heights (workforce, toolbar). Match the first row until the list ends.
    afterRenderEffect(() => {
      const list = this.taskList()?.nativeElement;
      if (!list) return;
      this.contentHeightPx();
      const top = Math.min(this.panY(), list.scrollHeight - list.clientHeight);
      if (Math.abs(list.scrollTop - top) >= 1) list.scrollTop = top;
    });

    // Re-clamp when track size, table chrome, or row height changes.
    effect(() => {
      this.timelineTrackWidthPx();
      this.effectiveTableWidth();
      this.contentHeightPx();
      untracked(() => this.clampPanToBounds());
    });

    // Adopt query_hash only when the URL changes from outside.
    // A selection writes the hash locally first; the following navigate()
    // must not pull the previous hash back and cancel that load.
    effect(() => {
      const routeHash = this.routeQueryHash();
      if (routeHash === this.pushedQueryHash) {
        return;
      }
      this.pushedQueryHash = routeHash;
      this.queryHash.set(routeHash);
      if (!routeHash) {
        this.queryString.set('');
        this.searchService.updateQuery('');
        return;
      }
      const options = new ListOptions();
      options.hash = routeHash;
      this.searchService.setListOptions(options);
    });

    this.searchService.listOptions
      .pipe(skip(1), takeUntilDestroyed(this.destroyRef))
      .subscribe((options) => {
        const nextHash = options?.hash || '';
        const nextQuery = options?.queryString || '';
        if (
          nextHash === this.queryHash() &&
          nextQuery === this.queryString()
        ) {
          return;
        }
        this.queryString.set(nextQuery);
        this.queryHash.set(nextHash);
        this.pushedQueryHash = nextHash;
        void this.router.navigate([], {
          relativeTo: this.route,
          queryParams: { query_hash: nextHash || null, container_key: null },
          queryParamsHandling: 'merge',
        });
        this.requestReload();
      });

    if (this.queryHash() && !this.queryString()) {
      const options = new ListOptions();
      options.hash = this.queryHash();
      this.searchService.setListOptions(options);
    }

    const nowLineInterval = setInterval(
      () => this.nowClock.update((n) => n + 1),
      60_000,
    );
    this.destroyRef.onDestroy(() => clearInterval(nowLineInterval));

    afterNextRender(
      () => {
        const el = this.graphScroll?.nativeElement;
        if (!el) return;

        // Non-passive so pinch / ctrl+wheel can preventDefault (page zoom).
        const onWheel = (event: WheelEvent) => this.onViewportWheel(event);
        el.addEventListener('wheel', onWheel, { passive: false });

        let lastWidth = 0;
        let wasMobile = this.mobile();
        const updateViewport = () => {
          this.viewportWidth.set(el.clientWidth);
          const width = this.graphViewportWidth();
          // Keep the visible date on rotation; a toolbar animation only
          // changes the height and must never move the time axis.
          if (lastWidth && width && width !== lastWidth && (wasMobile || this.mobile())) {
            this.setPan(this.panX() + (lastWidth - width) / 2, this.panY());
          } else {
            this.clampPanToBounds();
          }
          lastWidth = width;
          wasMobile = this.mobile();
        };
        updateViewport();
        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
          ro = new ResizeObserver(updateViewport);
          ro.observe(el);
        }

        this.destroyRef.onDestroy(() => {
          el.removeEventListener('wheel', onWheel);
          ro?.disconnect();
          if (this.zoomPersistTimer) {
            clearTimeout(this.zoomPersistTimer);
            this.zoomPersistTimer = null;
            this.settingsService.persistScale();
          }
        });
      },
      { injector: this.injector },
    );
  }

  protected onRowHeightChanged(value: number): void {
    const previous = this.settings().issueRowHeightPx;
    const top = this.panY();
    const band = this.roadmapBandHeightPx();
    this.settingsService.setIssueRowHeightPx(value, this.mobile());
    // Keep the first visible task in place when resizing a long list. The
    // milestone strip has its own height and the horizontal scale is unchanged.
    if (top > band) {
      const row = (top - band) / previous;
      this.setPan(this.panX(), band + row * this.settings().issueRowHeightPx);
    }
  }

  protected onScaleChanged(): void {
    this.hours24InDay.set(this.issueDateTimeSvc.issueDateTime.hours24InDay);
    const graphW = this.graphViewportWidth();
    if (graphW <= 0) return;
    const h24 = this.hours24InDay();
    const startV = unixSecondsVirtual(this.dateStart(), h24, '');
    const centerPx = this.panX() + graphW / 2;
    const centerVirtual = startV + centerPx * this.settings().oldScale;
    const nextLeft =
      (centerVirtual - startV) / this.settings().scale - graphW / 2;
    this.setPan(nextLeft, this.panY());
  }

  protected onFitToScreen(): void {
    const graphW = this.graphViewportWidth();
    if (graphW <= 0) return;
    const idealScale =
      (unixSeconds(this.dateEnd()) - unixSeconds(this.dateStart())) / graphW;
    const ticks = this.settingsService.ticks;
    for (const tick of ticks) {
      if (!tick.scale) continue;
      if (idealScale > tick.min && idealScale <= tick.scale) {
        let pct = Math.round((tick.scale * 50) / idealScale);
        pct = Math.max(50, Math.min(200, pct));
        this.settingsService.setScaleTick(tick.id);
        this.settingsService.setScaleValue(pct);
        this.setPan(0, this.panY());
        return;
      }
    }
    const lastTick = ticks[ticks.length - 1];
    if (lastTick) {
      this.settingsService.setScaleTick(lastTick.id);
      this.settingsService.setScaleValue(50);
      this.setPan(0, this.panY());
    }
  }

  protected onTaskListScroll(list: HTMLElement): void {
    const max = Math.max(0, list.scrollHeight - list.clientHeight);
    const top = Math.max(0, Math.min(max, list.scrollTop));
    // Ignore the scroll event caused by mirroring panY at the end of the list.
    if (Math.abs(top - Math.min(max, this.panY())) >= 1) {
      this.setPan(this.panX(), top);
    }
  }

  protected onScrollTo(item: TimelineIssue): void {
    if (this.mobile()) {
      this.onSelected(item);
      if (this.centerAtIssue(item)) {
        this.sidebarService.scrollToMain();
      } else {
        this.openTaskSidebar(item, true);
      }
      return;
    }
    if (this.table().compact && String(item.type) !== 'group') {
      this.compactTableOpen.set(false);
    }
    this.onSelected(item);
    this.centerAtIssue(item);
    this.openTaskSidebar(item, true);
  }

  /** Desktop keeps the chart visible; phones bring the task panel into view. */
  protected onOpenTask(item: TimelineIssue): void {
    this.onSelected(item);
    this.openTaskSidebar(item, this.mobile());
  }

  private openTaskSidebar(item: TimelineIssue, scroll: boolean): void {
    if (String(item.type) !== 'group' && item?.key) {
      this.sidebarService.setCurrentTask(item as Issue, { scroll });
    }
  }

  /**
   * Open create-task form with relationship prefilled:
   * left=prev, right=next, top=parent, bottom=child.
   */
  protected async onCreateRelated(event: {
    issue: TimelineIssue;
    direction: TimelineCreateDirection;
  }): Promise<void> {
    const issue = event.issue;
    if (!issue?.id || String(issue.type) === 'group') return;
    if (!issue.container?.id) return;

    const empty: IssueLinks = {
      parent: [],
      prev_issue: [],
      next_issue: [],
      related: [],
    };
    const selfLink = timelineIssueToLink(issue);
    let links: IssueLinks = empty;

    switch (event.direction) {
      case 'child':
        links = { ...empty, parent: [selfLink] };
        this.issueService.clearPendingSubtasks();
        break;
      case 'next':
        links = { ...empty, prev_issue: [selfLink] };
        this.issueService.clearPendingSubtasks();
        break;
      case 'prev':
        links = { ...empty, next_issue: [selfLink] };
        this.issueService.clearPendingSubtasks();
        break;
      case 'parent':
        links = empty;
        break;
    }

    await this.router.navigate([{ outlets: { section: ['task', 'new'] } }], {
      queryParamsHandling: 'preserve',
    });
    setTimeout(() => {
      this.issueService.updateFromTemplate({
        container: issue.container,
        links,
      } as Issue);
      if (event.direction === 'parent') {
        // Show on create form Subtasks; linked for real in RwIssueService.create().
        this.issueService.setPendingSubtasks([selfLink]);
      }
    });
  }

  protected onTreeExpanded(): void {
    this.stateService.recalculateIndexes(this.rootChild());
    this.treeRevision.update((v) => v + 1);
  }

  protected onSelected(item: TimelineIssue & { __selected?: boolean }): void {
    const pulse = (item as { __selected?: boolean }).__selected;
    if (typeof pulse === 'boolean') {
      const id =
        item.id !== undefined && item.id !== null && String(item.id).length > 0
          ? String(item.id)
          : null;
      if (pulse && id) {
        this.hoveredIssueId.set(id);
      } else if (!pulse && id && this.hoveredIssueId() === id) {
        this.hoveredIssueId.set(null);
      }
      return;
    }

    if (!item?.id) return;
    const previous = this.selectedIssueId();
    if (previous && previous !== item.id) {
      this.stateService.setSelected(previous, false);
    }
    this.selectedIssueId.set(item.id);
    this.stateService.setSelected(item.id, true);
  }

  protected linkKeyFor(link: TimelineLink): string {
    return `${link.issue.id}-${link.link.id}-${link.type}`;
  }

  protected isLinkHighlighted(layout: TimelineLinkLayout): boolean {
    return this.highlightedLinkKeys().has(this.linkKeyFor(layout.link));
  }

  protected onLinkHover(layout: TimelineLinkLayout, inside: boolean): void {
    const key = this.linkKeyFor(layout.link);
    if (inside) {
      this.hoveredLinkKey.set(key);
      return;
    }
    if (this.hoveredLinkKey() === key) {
      this.hoveredLinkKey.set(null);
    }
  }

  protected isIssueDimmed(issueId: string | null | undefined): boolean {
    const focus = this.linkFocusIssueIds();
    if (!focus || issueId == null) return false;
    return !focus.has(String(issueId));
  }

  protected isParentScopeHighlighted(layout: {
    issueIds: string[];
  }): boolean {
    const hoveredId = this.hoveredIssueId();
    if (!hoveredId) return false;
    return layout.issueIds.includes(hoveredId);
  }

  protected currentUserValue(): User | null {
    return this.currentUser() ?? null;
  }

  protected readonly userCardTooltipType: Type<UserCardComponent> =
    UserCardComponent;

  protected userCardTooltipDataFor(user: UserD | User | null): {
    user: UserD | User | null;
    asTooltip: boolean;
  } {
    return { user, asTooltip: true };
  }

  protected openUserProfile(user: UserD | User | null): void {
    const username = user
      ? this.userService.getUsername(user as User) || user.username || ''
      : '';
    if (!username) return;
    void this.router
      .navigate([{ outlets: { section: ['user', username, 'tasks'] } }])
      .then(() => {
        setTimeout(() => this.sidebarService.scrollToSection(), 200);
      });
  }

  /** Unique assignees from the timeline tree (current user first, then name). */
  private collectWorkforceUsers(nodes: TimelineIssue[]): (UserD & { id: string })[] {
    const byId = new Map<string, UserD & { id: string }>();
    const walk = (items?: TimelineIssue[]) => {
      for (const item of items || []) {
        if (String(item.type) !== 'group') {
          const list = item.assignes_calc?.length
            ? item.assignes_calc
            : item.assignes || [];
          for (const u of list) {
            if (u?.id && !byId.has(u.id)) {
              byId.set(u.id, { ...u, id: u.id });
            }
          }
        }
        if (item.childs?.length) {
          walk(item.childs);
        }
      }
    };
    walk(nodes);

    const me = this.currentUser()?.id;
    return [...byId.values()].sort((a, b) => {
      if (a.id === me) return -1;
      if (b.id === me) return 1;
      const an = (a.full_name || a.username || '').toLocaleLowerCase();
      const bn = (b.full_name || b.username || '').toLocaleLowerCase();
      return an.localeCompare(bn);
    });
  }

  protected onViewportWheel(event: WheelEvent): void {
    event.preventDefault();
    // Trackpad pinch (and ctrl/cmd+wheel) → zoom; plain wheel → pan.
    if (event.ctrlKey || event.metaKey) {
      this.applyGestureZoom(event);
      return;
    }
    const dx =
      event.shiftKey && event.deltaX === 0 ? event.deltaY : event.deltaX;
    const dy =
      event.shiftKey && event.deltaX === 0 ? 0 : event.deltaY;
    this.applyPanDelta(dx, dy);
  }

  protected onTimelinePinch(gesture: TimelinePinch | null): void {
    if (!gesture) {
      this.pinchOrigin = null;
      return;
    }
    const anchor = this.graphAnchor(gesture.centerX);
    if (anchor === null) return;
    if (!this.pinchOrigin) {
      const settings = this.settings();
      this.pinchOrigin = {
        settings,
        focusOffset: (this.panX() + anchor) * settings.scale,
      };
      return;
    }
    this.zoomAt(gesture.factor, anchor, this.pinchOrigin);
  }

  private graphAnchor(clientX: number): number | null {
    const viewport = this.graphScroll?.nativeElement;
    const width = this.graphViewportWidth();
    if (!viewport || width <= 0) return null;
    const x =
      clientX - viewport.getBoundingClientRect().left - this.effectiveTableWidth();
    return x >= 0 && x <= width ? x : width / 2;
  }

  private applyGestureZoom(event: WheelEvent): void {
    const anchor = this.graphAnchor(event.clientX);
    if (anchor === null) return;
    let delta = event.deltaY;
    if (event.deltaMode === 1) delta *= 16; // DOM_DELTA_LINE
    if (event.deltaMode === 2) delta *= this.graphViewportWidth();
    this.zoomAt(Math.exp(-delta * 0.01), anchor);
  }

  /** Keep the same virtual date under the cursor or between both fingers. */
  private zoomAt(
    factor: number,
    anchor: number,
    origin?: PinchOrigin,
  ): void {
    const focus =
      origin?.focusOffset ?? (this.panX() + anchor) * this.settings().scale;
    const changed = this.settingsService.applyGestureZoomFactor(factor, {
      persist: false,
      from: origin?.settings,
    });
    if (changed || origin) {
      this.setPan(focus / this.settings().scale - anchor, this.panY());
    }
    if (changed) this.scheduleZoomPersist();
  }

  private scheduleZoomPersist(): void {
    if (this.zoomPersistTimer) clearTimeout(this.zoomPersistTimer);
    this.zoomPersistTimer = setTimeout(() => {
      this.zoomPersistTimer = null;
      this.settingsService.persistScale();
    }, 280);
  }

  protected onCenterNow(): void {
    this.centerNow();
    if (this.mobile()) this.showChart();
  }

  protected onToggleWorkforce(): void {
    this.settingsService.setShowWorkforce(!this.settings().showWorkforce);
  }

  protected showChart(): void {
    this.sidebarService.scrollToMain();
  }

  protected onToggleTable(): void {
    if (this.table().compact) {
      this.compactTableOpen.update((open) => !open);
    } else {
      this.settingsService.setShowTable(!this.settings().showTable);
    }
  }

  protected onMilestoneListClick(m: Milestone): void {
    const cur = this.selectMilestone();
    if (cur?.id === m.id && !this.mobile()) {
      this.selectMilestone.set(null);
      return;
    }
    const p = milestoneSelectPayload(
      m,
      this.dateStart(),
      this.settings().scale,
      this.hours24InDay(),
    );
    if (!p) return;
    this.selectMilestone.set(p);
    if (this.mobile()) {
      this.showChart();
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => this.scrollGraphToMilestoneEnd(m));
    });
  }

  /** Formats `date_calc` / `date` for the milestone list (user timezone). */
  protected milestoneListDateLabel(m: Milestone): string {
    const dCalc = m.date_calc ? parseUtcLike(m.date_calc) : null;
    const dDate = m.date ? parseUtcLike(m.date) : null;
    if (!dCalc && !dDate) return '';
    const tz = this.timezone();
    const opts: Intl.DateTimeFormatOptions = {
      timeZone: tz,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    };
    const single = dCalc ?? dDate;
    if (!single) return '';
    try {
      const fmt = new Intl.DateTimeFormat(this.locale(), opts);
      if (dCalc && dDate) {
        const lo = dCalc < dDate ? dCalc : dDate;
        const hi = dCalc > dDate ? dCalc : dDate;
        if (this.mobile() && fmt.formatRange) return fmt.formatRange(lo, hi);
        const a = fmt.format(lo);
        const b = fmt.format(hi);
        return a === b ? a : `${a} — ${b}`;
      }
      return fmt.format(single);
    } catch {
      const fmt = new Intl.DateTimeFormat(undefined, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
      if (dCalc && dDate) {
        const lo = dCalc < dDate ? dCalc : dDate;
        const hi = dCalc > dDate ? dCalc : dDate;
        if (this.mobile() && fmt.formatRange) return fmt.formatRange(lo, hi);
        const a = fmt.format(lo);
        const b = fmt.format(hi);
        return a === b ? a : `${a} — ${b}`;
      }
      return fmt.format(single);
    }
  }

  /** Pans so the milestone’s end date sits near the center of the graph window. */
  private scrollGraphToMilestoneEnd(m: Milestone): void {
    const graphW = this.graphViewportWidth();
    if (graphW <= 0) return;
    const g = milestoneBarGeometry(
      m,
      this.dateStart(),
      this.settings().scale,
      this.hours24InDay(),
    );
    if (!g) return;
    const y = this.mobile()
      ? this.centeredRowTop(0, this.roadmapItems().indexOf(m), this.settings().milestoneRowHeightPx)
      : this.panY();
    this.setPan(g.rightPx - graphW / 2, y);
  }

  /** Stripe index for the i-th root row (aligned with visible subtree sizes). */
  protected stripeIndexForRoot(i: number): number {
    const childs = this.rootChild().childs;
    if (!childs || i <= 0) return 0;
    let sum = 0;
    for (let j = 0; j < i; j++) {
      sum += countVisibleTimelineRows(childs[j]);
    }
    return sum;
  }

  protected setAllBranches(opened: boolean): void {
    const openIndex: Record<string, boolean> = {};
    const openGroups: Record<string, boolean> = {};
    const walk = (node: TimelineIssue | undefined): void => {
      if (!node?.childs?.length) return;
      node._SHOWCHILDS = opened;
      const id = node.id != null && node.id !== '' ? String(node.id) : '';
      if (id) {
        if (String(node.type) === 'group') {
          openGroups[id] = opened;
        } else {
          openIndex[id] = opened;
        }
      }
      node.childs.forEach(walk);
    };
    const root = this.rootChild();
    root.childs?.forEach(walk);
    this.rootChild.set({ ...root });
    this.settingsService.replaceOpenIndexes(openIndex, openGroups);
    this.treeRevision.update((value) => value + 1);
  }

  protected onDrillInto(item: TimelineIssue): void {
    const issueKey = item?.key;
    if (!issueKey) return;
    const listener = new OQLParseListener(this.queryString());
    listener.switchValueInAtom('parent', 2, `"${issueKey}"`);
    this.onQueryChanged(listener.query || '');
  }

  protected onQueryChanged(query: string): void {
    this.searchService.updateQuery(query);
  }

  protected onTimelineDragStart(): void {
    this.dragTimeline = true;
  }

  protected onTimelineDrag(delta: TimelinePanDelta): void {
    if (!this.dragTimeline) return;
    this.applyPanDelta(delta.deltaX, delta.deltaY);
  }

  protected onTimelineDragEnd(): void {
    this.dragTimeline = false;
  }

  protected onResizeDown(event: MouseEvent): void {
    event.preventDefault();
    this.prevTableScreenX = event.screenX;

    this.resizeTableHandle = this.renderer.listen(
      'window',
      'mousemove',
      (e: MouseEvent) => {
        const delta = this.prevTableScreenX - e.screenX;
        this.prevTableScreenX = e.screenX;
        const next = this.effectiveTableWidth() - delta;
        if (next >= 200 && next <= 800) {
          this.settingsService.setTableWidth(next);
        }
      },
    );

    this.resizeTableEndHandle = this.renderer.listen(
      'window',
      'mouseup',
      () => {
        this.resizeTableHandle?.();
        this.resizeTableEndHandle?.();
        this.resizeTableHandle = null;
        this.resizeTableEndHandle = null;
      },
    );
  }

  /**
   * Maps server groups to the UI row model. No regrouping — only expand state
   * (`_SHOWCHILDS`) and group titles for display.
   */
  private applyServerGroups(groups: IssueGroup[]): void {
    const list = Array.isArray(groups) ? groups : [];
    const byParent = this.settingsService.grouping() === 'parent';
    const childs: TimelineIssue[] = [];
    list.forEach((group, index) => {
      const issues = this.applyExpandState((group.issues || []) as TimelineIssue[]);
      if (byParent && group.key == null) {
        const id = 'without-parent';
        childs.push({
          id,
          type: 'group' as const,
          title: this.translocoService.translate('timeline.withoutParent'),
          _SHOWCHILDS: this.groupShowChildsById(id),
          childs: issues,
        });
        return;
      }
      const id = this.serverGroupId(group, index);
      const parentKey = group.key as {
        key?: string;
        date_start_calc?: string;
        date_end_calc?: string;
        date_start_progress?: string;
        status?: TimelineIssue['status'];
        type?: TimelineIssue['type'];
      } | null;
      childs.push({
        id,
        type: 'group' as const,
        key: parentKey?.key,
        title: this.getGroupTitle(group),
        status: parentKey?.status,
        date_start_calc: parentKey?.date_start_calc as TimelineIssue['date_start_calc'],
        date_end_calc: parentKey?.date_end_calc as TimelineIssue['date_end_calc'],
        date_start_progress:
          parentKey?.date_start_progress as TimelineIssue['date_start_progress'],
        _SHOWCHILDS: this.groupShowChildsById(id),
        childs: issues,
      });
    });
    this.rootChild.set({
      type: 'root',
      _SHOWCHILDS: true,
      childs,
    });
    this.stateService.recalculateIndexes(this.rootChild());
  }

  private serverGroupId(group: IssueGroup, index: number): string {
    if (group.id) {
      return String(group.id);
    }
    const key = group.key as { id?: string } | null;
    if (key?.id) {
      return key.id;
    }
    if (group.key == null) {
      return 'all';
    }
    return `group-${index}`;
  }

  private groupShowChildsById(key: string): boolean {
    const stored = this.settings().open_index_group[key];
    return stored !== undefined ? stored : true;
  }

  private issueShowChilds(issue: TimelineIssue): boolean {
    if (issue.id) {
      const stored = this.settings().open_index[issue.id];
      if (stored !== undefined) {
        return stored;
      }
    }
    return issue._SHOWCHILDS ?? true;
  }

  private applyExpandState(issues: TimelineIssue[]): TimelineIssue[] {
    if (!issues.length) return issues;
    return issues.map((issue) => ({
      ...issue,
      _SHOWCHILDS: this.issueShowChilds(issue),
      childs: issue.childs?.length
        ? this.applyExpandState(issue.childs)
        : issue.childs,
    }));
  }

  private getGroupTitle(group: IssueGroup): string {
    const key = group.key as {
      title?: string;
      full_name?: string;
      name?: string;
      label?: string;
      username?: string;
    } | null;
    return (
      key?.title ||
      key?.full_name ||
      key?.name ||
      key?.label ||
      key?.username ||
      this.translocoService.translate('timeline.groupFallback')
    );
  }

  /**
   * Pan so "now" is centered. Uses the same virtual axis as the graph (`unixSecondsVirtual`).
   * Retries briefly if the viewport is not measured yet (first paint after load).
   */
  private centerNow(): void {
    this.centerOnNow(0);
  }

  private centerOnNow(attempt: number): void {
    const graphW = this.graphViewportWidth();
    if (graphW <= 0) {
      if (attempt < 24) {
        requestAnimationFrame(() => this.centerOnNow(attempt + 1));
      }
      return;
    }
    const h24 = this.hours24InDay();
    const nowV = unixSecondsVirtual(new Date(), h24, '');
    const startV = unixSecondsVirtual(this.dateStart(), h24, '');
    const scale = this.settings().scale;
    const nowOffset = (nowV - startV) / scale;
    this.setPan(nowOffset - graphW / 2, this.panY());
  }

  /** Remember the date currently at the horizontal center of the viewport. */
  private captureCameraCenter(): void {
    const graphW = this.graphViewportWidth();
    const scale = this.settings().scale;
    if (graphW <= 0 || !scale) {
      return;
    }
    const h24 = this.hours24InDay();
    const startV = unixSecondsVirtual(this.dateStart(), h24, '');
    this.preservedCenterVirtual =
      startV + (this.panX() + graphW / 2) * scale;
  }

  /** Re-apply {@link preservedCenterVirtual} after date range / data changes. */
  private restoreCameraCenter(attempt = 0): void {
    const centerV = this.preservedCenterVirtual;
    if (centerV == null) {
      this.clampPanToBounds();
      return;
    }
    const graphW = this.graphViewportWidth();
    const scale = this.settings().scale;
    if (graphW <= 0 || !scale) {
      if (attempt < 24) {
        requestAnimationFrame(() => this.restoreCameraCenter(attempt + 1));
      }
      return;
    }
    const h24 = this.hours24InDay();
    const startV = unixSecondsVirtual(this.dateStart(), h24, '');
    this.setPan((centerV - startV) / scale - graphW / 2, this.panY());
  }

  private centerAtIssue(issue: TimelineIssue): boolean {
    const graphW = this.graphViewportWidth();
    const centerDate = timelineIssueBarStart(issue);
    if (!centerDate || graphW <= 0) return false;
    const h24 = this.hours24InDay();
    const centerV = unixSecondsVirtual(centerDate, h24, 'start');
    const startV = unixSecondsVirtual(this.dateStart(), h24, '');
    const nextLeft =
      (centerV - startV) / this.settings().scale - graphW / 2;
    const y = this.mobile()
      ? this.centeredRowTop(
          this.roadmapBandHeightPx(),
          flattenVisibleTimelinePreorder(this.rootChild().childs).indexOf(issue),
          this.settings().issueRowHeightPx,
        )
      : this.panY();
    this.setPan(nextLeft, y);
    return true;
  }

  private centeredRowTop(offset: number, index: number, rowHeight: number): number {
    if (index < 0) return this.panY();
    return offset + (index + 0.5) * rowHeight - this.graphViewportHeight() / 2;
  }

  private graphViewportHeight(): number {
    const height = this.graphScroll?.nativeElement.clientHeight ?? 0;
    return Math.max(0, height - this.headerHeightPx);
  }

  /** Visible graph width (viewport minus sticky table chrome). */
  private graphViewportWidth(): number {
    const el = this.graphScroll?.nativeElement;
    if (!el) return 0;
    return Math.max(0, el.clientWidth - this.effectiveTableWidth());
  }

  private applyPanDelta(deltaX: number, deltaY: number): void {
    this.toolbar.pan(deltaX, deltaY);
    this.setPan(this.panX() + deltaX, this.panY() + deltaY);
  }

  private setPan(x: number, y: number): void {
    const clamped = this.clampPanValues(x, y);
    this.panX.set(clamped.x);
    this.panY.set(clamped.y);
  }

  private clampPanToBounds(): void {
    const clamped = this.clampPanValues(this.panX(), this.panY());
    if (clamped.x !== this.panX()) this.panX.set(clamped.x);
    if (clamped.y !== this.panY()) this.panY.set(clamped.y);
  }

  /** On mobile the chart stops at the same rows as the native task list. */
  private clampPanValues(x: number, y: number): { x: number; y: number } {
    return clampTimelinePan(
      x,
      y,
      this.timelineTrackWidthPx(),
      this.graphViewportWidth(),
      this.mobile() ? this.contentHeightPx() : undefined,
      this.mobile() ? this.graphViewportHeight() : undefined,
    );
  }

  protected requestReload(): void {
    if (this.loading()) {
      this.pendingReload.set(true);
      return;
    }
    this.reloadCounter.update((v) => v + 1);
  }

  /**
   * Unique keys for @for over groups/issues: duplicate titles (e.g. fallback label)
   * must not collapse to one DOM node.
   */
  protected trackRootRow(index: number, row: TimelineIssue): string {
    const id = row.id;
    if (id !== undefined && id !== null && String(id).length > 0) {
      return String(id);
    }
    return `root-row-${index}`;
  }
}

