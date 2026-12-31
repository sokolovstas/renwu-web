import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwTaskBlockComponent,
  RwTaskLayoutComponent,
  estimateBarDays,
} from '@renwu/app-ui';
import {
  RW_SELECT_MODELS,
  RwButtonComponent,
  RwCheckboxComponent,
  RwDatePipe,
  RwDurationToStringPipe,
  RwIconComponent,
  RwSelectComponent,
  RwTextInputComponent,
  RwTooltipDirective,
} from '@renwu/components';
import {
  DashboardWidget,
  DashboardWidgetType,
  Issue,
  QueryBuilderComponent,
  RwQueryBuilderService,
} from '@renwu/core';
import {
  Subject,
  catchError,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import {
  AgendaMetric,
  DashboardIssueGroup,
  groupIssues,
  weekOverview,
} from '../dashboard-groups';
import { DashboardIssuesService } from '../dashboard-issues.service';
import { preferredView } from '../dashboard.defaults';
import { MilestonesComponent } from '../milestones/milestones.component';
import { widgetSelectModels } from './widget-select-models';

@Component({
  selector: 'renwu-dashboard-widget',
  standalone: true,
  imports: [
    FormsModule,
    TranslocoPipe,
    RwButtonComponent,
    RwCheckboxComponent,
    RwDatePipe,
    RwDurationToStringPipe,
    RwIconComponent,
    RwSelectComponent,
    RwTextInputComponent,
    RwTooltipDirective,
    RwTaskBlockComponent,
    RwTaskLayoutComponent,
    QueryBuilderComponent,
    MilestonesComponent,
  ],
  providers: [
    RwQueryBuilderService,
    { provide: RW_SELECT_MODELS, useFactory: widgetSelectModels },
  ],
  templateUrl: './widget.component.html',
  styleUrl: './widget.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardWidgetComponent {
  private data = inject(DashboardIssuesService);
  widget = input.required<DashboardWidget>();
  editable = input(false);
  dragging = input(false);
  dropTarget = input(false);
  first = input(false);
  last = input(false);
  changed = output<DashboardWidget>();
  removed = output<void>();
  move = output<number>();
  issueClick = output<Issue>();
  dragHandleStart = output<DragEvent>();
  dragHandleEnd = output<void>();

  readonly milestones = viewChild(MilestonesComponent);
  readonly previewCard = RwTaskBlockComponent;
  readonly days = estimateBarDays;
  readonly retry = new Subject<void>();
  readonly draft = signal<DashboardWidget | null>(null);
  readonly confirmDelete = signal(false);
  readonly result = toSignal(
    toObservable(this.widget).pipe(
      distinctUntilChanged(
        (a, b) => a.source === b.source && a.query === b.query,
      ),
      switchMap((widget) =>
        widget.source === 'milestones'
          ? of(null)
          : this.retry.pipe(
              startWith(undefined),
              switchMap(() =>
                this.data.issues(widget).pipe(
                  map((issues) => ({ issues:issues ?? [], error:issues===null })),
                  catchError(() => of({ issues: [] as Issue[], error: true })),
                  startWith(null),
                ),
              ),
            ),
      ),
    ),
  );
  readonly issues = computed(() => {
    const issues = this.result()?.issues || [];
    return this.widget().hideParents
      ? issues.filter((issue) => !issue.have_childs)
      : issues;
  });
  readonly metricKeys: AgendaMetric[] = [
    'open',
    'active',
    'overdue',
    'undated',
  ];
  readonly filter = signal<AgendaMetric | null>(null);
  readonly expanded = signal<Record<string, boolean>>({});
  readonly agenda = computed(() =>
    this.widget().groupBy === 'agenda'
      ? weekOverview(this.issues(), this.data.today())
      : null,
  );
  readonly groups = computed(() => {
    const mode = this.widget().groupBy;
    const agenda = this.agenda();
    const filter = this.filter();
    const groups: DashboardIssueGroup[] = agenda
      ? filter
        ? [{ id: filter, kind: 'all', issues: agenda.metrics[filter] }]
        : agenda.groups
      : groupIssues(this.issues(), mode, this.data.today());
    return groups.map((group) => {
      const expandable =
        (mode === 'brief' || mode === 'agenda') && group.issues.length > 5;
      return {
        ...group,
        expandable,
        visible:
          expandable && !this.expanded()[group.id]
            ? group.issues.slice(0, 5)
            : group.issues,
        effort: group.issues.reduce(
          (sum, i) => sum + (i.estimated_time || 0),
          0,
        ),
      };
    });
  });

  toggleGroup(id: string) {
    this.expanded.update((state) => ({ ...state, [id]: !state[id] }));
  }

  toggleMetric(key: AgendaMetric) {
    this.filter.update((current) => (current === key ? null : key));
  }

  readonly groupedFields = computed(() => [this.widget().groupBy]);

  toggleSettings() {
    this.confirmDelete.set(false);
    this.draft.set(this.draft() ? null : { ...this.widget() });
  }
  setType(type: DashboardWidgetType) {
    this.draft.update((w) => ({ ...w, type, view: preferredView(type) }));
  }
  apply() {
    const w = this.draft();
    if (!this.editable() || !w) return;
    this.filter.set(null);
    this.expanded.set({});
    this.changed.emit({ ...w, title: w.title.trim() });
    this.draft.set(null);
  }
}
