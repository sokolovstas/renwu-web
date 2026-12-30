import {
  afterNextRender,
  Injector,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Input,
  Output,
  ViewChild,
  ViewEncapsulation,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwDropDownComponent,
  RwPreventParentScrollDirective,
} from '@renwu/components';
import {
  catchError,
  defaultIfEmpty,
  defer,
  forkJoin,
  of,
  Subscription,
} from 'rxjs';
import { RwDataService } from '../data/data.service';
import { OQLParseListener } from '../search/oql/OQLParseListener';
import { RwQueryBuilderService } from '../search/query-builder.service';
import {
  SavedSearchQuery,
  SearchHint,
  SearchHistory,
} from '../search/search.model';

let nextBuilderId = 0;
const HISTORY_LIMIT = 20;

export type QueryListItem =
  | { kind: 'separator'; id: string; label: string }
  | {
      kind: 'saved';
      id: string;
      label: string;
      title?: string;
      query: string;
      saved: SavedSearchQuery;
    }
  | {
      kind: 'history';
      id: string;
      label: string;
      query: string;
    };

@Component({
  selector: 'renwu-query-builder',
  standalone: true,
  imports: [
    RwDropDownComponent,
    RwButtonComponent,
    RwPreventParentScrollDirective,
    TranslocoPipe,
  ],
  templateUrl: './query-builder.component.html',
  styleUrl: './query-builder.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class QueryBuilderComponent {
  private readonly queryBuilderService = inject(RwQueryBuilderService);
  private readonly dataService = inject(RwDataService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private hintRequest?: Subscription;
  private listRequest?: Subscription;

  @ViewChild('queriesDropdown') queriesDropdown: RwDropDownComponent;
  @ViewChild('queriesToggle', { read: ElementRef })
  private toggle: ElementRef<HTMLElement>;
  @ViewChild('searchInput') private input: ElementRef<HTMLInputElement>;

  readonly id = 'rw-query-' + nextBuilderId++;
  readonly inputFocus = signal(false);
  readonly hints = signal<SearchHint[]>([]);
  readonly hintHovered = signal(-1);
  readonly showHintsContainer = computed(
    () => this.inputFocus() && this.hints().length > 0,
  );
  readonly queryListItems = signal<QueryListItem[]>([]);
  readonly queryListLoading = signal(false);
  readonly queryListHovered = signal(-1);
  readonly listOpen = signal(false);
  readonly queryString = signal('');
  readonly errors = computed(
    () => new OQLParseListener(this.queryString()).errors.length,
  );

  @Output() queryChange = new EventEmitter<string>();
  @Input() emitOnChange = false;
  @Input() disabled = false;

  @Input()
  set query(value: string) {
    if (value !== this.queryString()) this.clearHints();
    this.queryString.set(value ?? '');
  }

  onQueriesDisplayed(): void {
    if (this.disabled) {
      this.queriesDropdown?.closeDropdown();
      return;
    }
    this.clearHints();
    this.listRequest?.unsubscribe();
    this.listOpen.set(true);
    this.queryListLoading.set(true);
    this.queryListHovered.set(-1);
    this.queryListItems.set([]);
    this.listRequest = forkJoin({
      saved: this.dataService.getSearchQueries().pipe(
        defaultIfEmpty([]),
        catchError(() => of([] as SavedSearchQuery[])),
      ),
      history: this.dataService.searchHistory().pipe(
        defaultIfEmpty([]),
        catchError(() => of([] as SearchHistory[])),
      ),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ saved, history }) => {
        const items = this.buildQueryList(saved ?? [], history ?? []);
        this.queryListItems.set(items);
        this.queryListHovered.set(
          items.findIndex((item) => item.kind !== 'separator'),
        );
        this.queryListLoading.set(false);
      });
    // The dropdown renders its template immediately after emitting displayed.
    afterNextRender(
      () => {
        if (!this.destroyRef.destroyed && this.listOpen()) {
          this.host.nativeElement
            .querySelector<HTMLElement>('#' + this.id + '-stored')
            ?.focus({ preventScroll: true });
        }
      },
      { injector: this.injector },
    );
  }

  onQueriesClosed(): void {
    this.listRequest?.unsubscribe();
    this.listOpen.set(false);
    this.queryListLoading.set(false);
  }

  private closeList(): void {
    this.onQueriesClosed();
    this.queriesDropdown?.closeDropdown();
    this.toggle?.nativeElement.focus({ preventScroll: true });
  }

  onListKey(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      this.closeList();
      return;
    }
    if (
      !['Escape', 'Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(
        event.key,
      )
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      this.closeList();
      return;
    }
    const items = this.queryListItems();
    const current = this.queryListHovered();
    if (current < 0) return;
    if (event.key === 'Enter' || event.key === ' ') {
      this.selectStoredQuery(items[current]);
      return;
    }
    const step = event.key === 'ArrowDown' || event.key === 'Home' ? 1 : -1;
    let next =
      event.key === 'Home' ? -1 : event.key === 'End' ? items.length : current;
    do {
      next += step;
    } while (items[next]?.kind === 'separator');
    if (items[next]) {
      this.queryListHovered.set(next);
      this.scrollToOption('-stored-', next);
    }
  }

  selectStoredQuery(item: QueryListItem, event?: MouseEvent): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.disabled || !item || item.kind === 'separator') return;
    this.closeList();
    this.clearHints();
    this.queryString.set(item.query);
    this.queryChange.next(item.query);
  }

  private buildQueryList(
    saved: SavedSearchQuery[],
    history: SearchHistory[],
  ): QueryListItem[] {
    const items: QueryListItem[] = [];

    if (saved.length) {
      items.push({
        kind: 'separator',
        id: 'sep-saved',
        label: 'core.query-builder-saved',
      });
      for (const q of saved) {
        const query = q.query_string || '';
        items.push({
          kind: 'saved',
          id: `saved-${q.id || query}`,
          label: q.title || query,
          title: q.title,
          query,
          saved: q,
        });
      }
    }

    const historyItems = history
      .map((h) => {
        const query = h.query_string || h.query || '';
        return {
          kind: 'history' as const,
          id: `history-${h.id || h.hash || query}`,
          label: query,
          query,
        };
      })
      .filter((h) => !!h.query)
      .slice(0, HISTORY_LIMIT);

    if (historyItems.length) {
      items.push({
        kind: 'separator',
        id: 'sep-history',
        label: 'core.query-builder-history',
      });
      items.push(...historyItems);
    }

    return items;
  }

  private scrollToOption(prefix: string, index: number) {
    this.host.nativeElement
      .querySelector<HTMLElement>('#' + this.id + prefix + index)
      ?.scrollIntoView?.({ block: 'nearest' });
  }

  onSearchKeyDown(event: KeyboardEvent): void {
    if (event.isComposing || this.disabled) return;
    if (
      event.key === 'Escape' &&
      (this.showHintsContainer() ||
        (this.hintRequest && !this.hintRequest.closed))
    ) {
      event.preventDefault();
      event.stopPropagation();
      this.clearHints();
      return;
    }
    if (
      event.key === 'Enter' ||
      (event.key === 'Tab' && !event.shiftKey && this.showHintsContainer())
    ) {
      event.preventDefault();
      const hint =
        this.hints()[
          event.key === 'Tab'
            ? Math.max(0, this.hintHovered())
            : this.hintHovered()
        ];
      if (hint) this.selectHint(hint);
      else this.onSearch();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    if (!this.showHintsContainer()) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.updateHint();
      }
      return;
    }
    event.preventDefault();
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const next = Math.max(
      0,
      Math.min(this.hints().length - 1, this.hintHovered() + delta),
    );
    this.hintHovered.set(next);
    this.scrollToOption('-hint-', next);
  }

  onSearchKeyUp(event: KeyboardEvent): void {
    if (
      !event.isComposing &&
      ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)
    )
      this.updateHint();
  }

  onInput(event: Event): void {
    if (!(event as InputEvent).isComposing)
      this.setQueryString(this.input.nativeElement.value);
  }

  updateHint(selectFirst = true): void {
    if (!this.inputFocus() || this.disabled) return;
    this.clearHints();
    this.hintRequest = defer(() =>
      this.queryBuilderService.getHints(
        this.queryString(),
        this.input.nativeElement.selectionStart,
      ),
    )
      .pipe(
        catchError(() => of([] as SearchHint[])),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        // Enter on a complete typed query must not silently replace its final value.
        this.hintHovered.set(
          result?.length && (selectFirst || this.errors()) ? 0 : -1,
        );
        this.hints.set(result || []);
      });
  }

  onInputBlur(): void {
    this.inputFocus.set(false);
    this.clearHints();
  }

  private clearHints(): void {
    this.hintRequest?.unsubscribe();
    this.hintHovered.set(-1);
    this.hints.set([]);
  }

  selectHint(hint: SearchHint): void {
    this.clearHints();
    if (!hint || this.disabled) return;
    const input = this.input.nativeElement;
    const result = this.queryBuilderService.setHint(
      this.queryString(),
      hint,
      input.selectionStart,
    );
    if (!result) return;
    const query = result.query.trimStart();
    this.queryString.set(query);
    input.value = query;
    const position = Math.max(0, result.position - 1);
    input.setSelectionRange(position, position);
    if (!this.errors()) this.queryChange.next(query);
  }

  onSearch(): void {
    if (this.disabled) return;
    this.clearHints();
    this.queryChange.next(this.queryString());
  }

  onClear(event?: MouseEvent): void {
    event?.preventDefault();
    event?.stopPropagation();
    if (this.disabled || !this.queryString() || (event && event.button !== 0))
      return;
    this.queryString.set('');
    this.clearHints();
    this.input.nativeElement.focus({ preventScroll: true });
    this.queryChange.next('');
  }

  setQueryString(queryString: string): void {
    this.clearHints();
    if (queryString === this.queryString()) return;
    this.queryString.set(queryString ?? '');
    if (queryString) this.updateHint(false);
    if (this.emitOnChange && !this.errors())
      this.queryChange.next(this.queryString());
  }
}
