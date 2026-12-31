import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  signal,
  afterNextRender,
  Input,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  InlineLoader,
  TRANSLOCO_SCOPE,
  TranslocoPipe,
} from '@jsverse/transloco';
import { RenwuSearchOverlayService, RwSidebarService } from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwIconComponent,
  RwTextInputComponent,
  RwTooltipDirective,
} from '@renwu/components';
import {
  AvatarComponent,
  injectIssueUpdates,
  Issue,
  IssuePriorityComponent,
  IssueStatusComponent,
  IssueTypeComponent,
  RwDataService,
  RwUserService,
} from '@renwu/core';
import {
  BehaviorSubject,
  Subject,
  catchError,
  combineLatest,
  defaultIfEmpty,
  defer,
  merge,
  timer,
  throwIfEmpty,
  distinctUntilChanged,
  map,
  of,
  shareReplay,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import {
  GROUP_ISSUES,
  GROUP_PEOPLE,
  GROUP_PROJECTS,
  GROUP_RECENT,
  SpotlightGroup,
  SpotlightItem,
  buildSpotlightItems,
  flattenGroups,
  groupSpotlightItems,
  moveActiveIndex,
} from './spotlight-results';

const createInlineLoader = (languages: Array<string>): InlineLoader => {
  const translocoInlineLoader: InlineLoader = {};
  languages.forEach((lang) => {
    translocoInlineLoader[lang] = () => import(`../../i18n/${lang}.json`);
  });
  return translocoInlineLoader;
};

@Component({
  selector: 'renwu-search-spotlight',
  standalone: true,
  imports: [
    AsyncPipe,
    FormsModule,
    RwButtonComponent,
    RwTextInputComponent,
    RwTooltipDirective,
    TranslocoPipe,
    RwIconComponent,
    AvatarComponent,
    IssueTypeComponent,
    IssuePriorityComponent,
    IssueStatusComponent,
  ],
  providers: [
    {
      provide: TRANSLOCO_SCOPE,
      useValue: {
        scope: 'search',
        loader: createInlineLoader(['en', 'ru', 'zh']),
      },
    },
  ],
  templateUrl: './spotlight.component.html',
  styleUrl: './spotlight.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SearchSpotlightComponent implements OnInit {
  @Input() variant: 'overlay' | 'page' = 'overlay';

  @ViewChild('queryInput')
  queryInput?: RwTextInputComponent;

  private readonly dataService = inject(RwDataService);
  private readonly userService = inject(RwUserService);
  private readonly router = inject(Router);
  private readonly sidebarService = inject(RwSidebarService);
  readonly overlay = inject(RenwuSearchOverlayService);
  private readonly destroy = inject(DestroyRef);

  readonly query = new BehaviorSubject('');
  readonly activeIndex = signal(0);
  private readonly refresh = new Subject<void>();
  private readonly updates = injectIssueUpdates();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private previousFocus?: HTMLElement;
  private items: SpotlightItem[] = [];

  get listId(): string {
    return 'spotlight-' + this.variant;
  }

  private readonly projects$ = defer(() =>
    this.dataService.getContainers(),
  ).pipe(
    throwIfEmpty(),
    shareReplay({ bufferSize: 1, refCount: true }),
    catchError(() => of(null)),
  );

  // Switching before the typing delay immediately discards the previous
  // selection and cancels its in-flight request, including after clearing.
  readonly view$ = merge(
    this.query.pipe(
      map((query) => query.trim()),
      distinctUntilChanged(),
      map((query) => ({ query, live: false })),
    ),
    this.refresh.pipe(
      map(() => ({ query: this.query.value.trim(), live: false })),
    ),
    this.updates(['*'], 500).pipe(
      map(() => ({ query: this.query.value.trim(), live: true })),
    ),
  ).pipe(
    switchMap(({ query, live }) => {
      const result = this.results(query);
      return live ? result : result.pipe(startWith(this.toView([], 'loading')));
    }),
    tap((view) => {
      const active = this.items[this.activeIndex()];
      this.items = view.items;
      const next = active
        ? this.items.findIndex(
            (item) => item.kind === active.kind && item.id === active.id,
          )
        : 0;
      this.activeIndex.set(Math.max(0, next));
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  private results(query: string) {
    if (!query) {
      return defer(() => this.dataService.getUserTasks('recent')).pipe(
        map((issues) =>
          this.toView(
            (issues || [])
              .filter((issue) => !!issue.key)
              .slice(0, 8)
              .map((issue) => ({
                id: issue.id || issue.key,
                kind: 'issue' as const,
                group: GROUP_RECENT,
                groupOrder: 0,
                title: issue.title || issue.key,
                subtitle: issue.key,
                issue,
              })),
          ),
        ),
        defaultIfEmpty(this.toView([], 'unavailable')),
        catchError(() => of(this.toView([], 'unavailable'))),
      );
    }
    const tasks = timer(200).pipe(
      switchMap(() => this.dataService.quickSearch(query)),
      defaultIfEmpty(null),
      catchError(() => of(null)),
    );
    return combineLatest([
      tasks,
      this.userService.userList,
      this.projects$,
    ]).pipe(
      map(([response, users, projects]) => {
        const items = buildSpotlightItems({
          query,
          issues: response?.issues || [],
          hits: response?.hits || [],
          users: users || [],
          projects: projects || [],
        });
        return this.toView(
          items,
          !response || !projects ? 'unavailable' : 'ready',
        );
      }),
    );
  }

  ngOnInit(): void {
    if (this.variant === 'page') {
      this.focusQuery();
      return;
    }
    this.overlay.open$
      .pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroy))
      .subscribe((open) => {
        if (open) {
          this.query.next('');
          this.previousFocus = document.activeElement as HTMLElement;
          this.focusQuery();
        } else {
          this.items = [];
          this.previousFocus?.focus({ preventScroll: true });
          this.previousFocus = undefined;
        }
      });
  }

  private focusQuery(): void {
    afterNextRender(() => this.queryInput?.setFocus(), {
      injector: this.injector,
    });
  }

  onQuery(value: string): void {
    this.query.next(value || '');
  }

  retry(): void {
    this.refresh.next();
    this.focusQuery();
  }

  onPanelKeydown(event: KeyboardEvent): void {
    if (event.isComposing || event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (this.variant === 'overlay') this.closeOverlay();
      else if (this.query.value) this.onQuery('');
      return;
    }
    if (event.key === 'Tab' && this.variant === 'overlay') {
      const controls = Array.from(
        this.element.nativeElement.querySelectorAll<HTMLElement>(
          '.search-spotlight__panel input, .search-spotlight__panel [role=button][tabindex="0"]',
        ),
      );
      if (event.shiftKey && event.target === controls[0]) {
        event.preventDefault();
        controls.at(-1)?.focus();
      } else if (!event.shiftKey && event.target === controls.at(-1)) {
        event.preventDefault();
        controls[0]?.focus();
      }
      return;
    }

    if (
      event.target &&
      event.target !== this.queryInput?.container.nativeElement
    )
      return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.items.length) return;
      const next = moveActiveIndex(
        this.activeIndex(),
        event.key === 'ArrowDown' ? 1 : -1,
        this.items.length,
      );
      this.activeIndex.set(next);
      this.element.nativeElement
        .querySelector('#' + this.optionId(next))
        ?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const item = this.items[this.activeIndex()];
      if (item && !event.repeat) this.openItem(item);
    }
  }

  optionId(index: number): string {
    return this.listId + '-' + index;
  }

  openItem(item: SpotlightItem): void {
    if (!this.items.includes(item)) return;
    if (item.kind === 'history' && item.historyQuery) {
      this.onQuery(item.historyQuery);
      this.focusQuery();
      return;
    }
    if (item.kind === 'issue' && item.issue) {
      this.sidebarService.setCurrentTask(item.issue);
    } else if (item.kind === 'user' && item.user?.username) {
      void this.router.navigate([
        { outlets: { section: ['user', item.user.username] } },
      ]);
    } else if (item.kind === 'project' && item.project?.key) {
      void this.router.navigate(['/project', item.project.key]);
    } else {
      return;
    }
    this.closeOverlay();
  }

  closeOverlay(): void {
    if (this.variant === 'overlay') this.overlay.hide();
  }

  assigneeName(issue?: Issue): string {
    const user = issue?.assignes?.[0] || issue?.assignes_calc?.[0];
    return user?.full_name || user?.username || '';
  }

  groupTranslateKey(group: SpotlightGroup): string {
    return [GROUP_PEOPLE, GROUP_PROJECTS, GROUP_RECENT, GROUP_ISSUES].includes(
      group.id,
    )
      ? 'search.' + group.id
      : '';
  }

  private toView(
    items: SpotlightItem[],
    state: 'loading' | 'ready' | 'unavailable' = 'ready',
  ) {
    const groups = groupSpotlightItems(items);
    const sorted = flattenGroups(groups);
    return { groups, items: sorted, state };
  }
}
