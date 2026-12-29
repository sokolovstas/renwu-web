import {
  AfterViewInit,
  DestroyRef,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwPageComponent, RwSidebarService } from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwCheckboxComponent,
  RwTextInputComponent,
  RW_SELECT_MODELS,
  RwSelectComponent,
} from '@renwu/components';
import {
  Dashboard,
  DashboardWidget,
  Issue,
  RwSearchService,
} from '@renwu/core';
import { DashboardMilestonesService } from '../milestones/dashboard-milestones.service';
import { milestoneSelectModels } from '../milestones/milestone-select-model';
import { DashboardIssuesService } from '../dashboard-issues.service';
import { Subject, catchError, startWith, of, switchMap } from 'rxjs';
import {
  createPreset,
  createQueryWidget,
  PRESETS,
  widgetsFromSettings,
  defaultWidgets,
  reorderWidgets,
} from '../dashboard.defaults';
import { DashboardService } from '../dashboard.service';
import { DashboardWidgetComponent } from '../widget/widget.component';

@Component({
  selector: 'renwu-dashboard-main',
  standalone: true,
  imports: [
    FormsModule,
    RwPageComponent,
    RwButtonComponent,
    RwCheckboxComponent,
    RwTextInputComponent,
    RwSelectComponent,
    TranslocoPipe,
    DashboardWidgetComponent,
  ],
  providers: [
    DashboardIssuesService,
    RwSearchService,
    DashboardMilestonesService,
    { provide: RW_SELECT_MODELS, useFactory: milestoneSelectModels },
  ],
  templateUrl: './main.component.html',
  styleUrl: './main.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainComponent implements AfterViewInit {
  private sidebarService = inject(RwSidebarService);
  readonly dashboardService = inject(DashboardService);
  private transloco = inject(TranslocoService);
  private destroyRef = inject(DestroyRef);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  dashboard = signal<Dashboard | null>(null);
  widgets = signal<DashboardWidget[]>([]);
  dragFrom = signal<number | null>(null);
  dropOver = signal<number | null>(null);
  canEdit = computed(() => this.dashboardService.isOwner(this.dashboard()));

  milestoneIds: string[] = [];
  readonly deleting = signal<string | null>(null);
  readonly deleteError = signal(false);
  readonly panel = signal<'delete' | 'settings' | 'add' | 'milestones' | null>(
    null,
  );
  readonly resetConfirm = signal(false);
  readonly status = signal<'loading' | 'loaded' | 'error'>('loading');
  readonly retry = new Subject<void>();

  constructor() {
    this.route.paramMap
      .pipe(
        switchMap((params) =>
          this.retry.pipe(
            startWith(undefined),
            switchMap(() => {
              this.status.set('loading');
              this.deleteError.set(false);
              this.dashboard.set(null);
              this.dashboardService.activeId.set(null);
              this.panel.set(null);
              this.resetConfirm.set(false);
              this.onDragEnd();
              const id = params.get('id');
              return (
                id
                  ? this.dashboardService.get(id)
                  : this.dashboardService.ensureMine()
              ).pipe(catchError(() => of(null)));
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((dashboard) => {
        if (!dashboard) {
          this.status.set('error');
          return;
        }
        const widgets = widgetsFromSettings(dashboard);
        this.dashboard.set({ ...dashboard, widgets });
        this.widgets.set(widgets);
        this.dashboardService.activeId.set(dashboard.id);
        this.status.set('loaded');
      });
  }

  deleteDashboard() {
    const id = this.dashboard()?.id;
    if (
      !id ||
      this.panel() !== 'delete' ||
      !this.canEdit() ||
      this.deleting() ||
      this.dashboardService.saveState()[id] === 'saving'
    )
      return;
    this.deleting.set(id);
    this.deleteError.set(false);
    this.dashboardService.delete(id).subscribe({
      next: () => {
        this.deleting.set(null);
        if (this.dashboard()?.id !== id || this.destroyRef.destroyed) return;
        this.dashboard.set(null);
        const list = this.dashboardService.dashboards();
        const next =
          list.find((d) => this.dashboardService.isOwner(d)) ?? list[0];
        void this.router.navigate(
          next ? ['/dashboard', next.id] : ['/search'],
          { replaceUrl: true },
        );
      },
      error: () => {
        this.deleting.set(null);
        if (this.dashboard()?.id === id) this.deleteError.set(true);
      },
    });
  }

  toggle(panel: 'settings' | 'add' | 'delete') {
    if (this.deleting()) return;
    this.deleteError.set(false);
    this.resetConfirm.set(false);
    this.panel.set(
      this.panel() === panel ||
        (this.panel() === 'delete' && panel === 'settings')
        ? null
        : panel,
    );
  }

  ngAfterViewInit(): void {
    this.sidebarService.scrollToMain();
  }

  issueClick(issue: Issue): void {
    this.sidebarService.currentTask.next(issue);
  }

  onWidgetChange(index: number, widget: DashboardWidget): void {
    if (!this.canEdit()) {
      return;
    }
    const next = [...this.widgets()];
    next[index] = widget;
    this.persist(next);
  }

  removeWidget(index: number): void {
    if (!this.canEdit()) {
      return;
    }
    const next = this.widgets().filter((_, i) => i !== index);
    this.persist(next);
  }

  addWidget(key: keyof typeof PRESETS): void {
    if (!this.canEdit()) {
      return;
    }
    this.persist([createPreset(key), ...this.widgets()]);
    this.panel.set(null);
  }

  chooseMilestones() {
    this.milestoneIds = [];
    this.panel.set('milestones');
  }
  addMilestones() {
    if (!this.canEdit() || !this.milestoneIds.length) return;
    const widget = createQueryWidget({
      source: 'milestones',
      cols: this.milestoneIds.length > 1 ? 2 : 1,
      titleKey: 'milestones',
      milestoneIds: this.milestoneIds,
      query: '',
    });
    this.persist([widget, ...this.widgets()]);
    this.panel.set(null);
  }

  resetLayout(): void {
    if (!this.canEdit()) {
      return;
    }
    this.persist(defaultWidgets());
    this.panel.set(null);
    this.resetConfirm.set(false);
    this.dragFrom.set(null);
    this.dropOver.set(null);
  }

  setShared(shared: boolean) {
    if (this.canEdit()) this.update({ ...this.dashboard(), shared });
  }
  commitTitle(value: string) {
    if (!this.canEdit()) return;
    const title =
      value.trim() ||
      this.dashboard().title ||
      this.transloco.translate('dashboard.my-day');
    if (title !== this.dashboard().title)
      this.update({ ...this.dashboard(), title });
  }
  moveWidget(from: number, by: number) {
    if (this.canEdit())
      this.persist(reorderWidgets(this.widgets(), from, from + by));
  }
  onDragStart(index: number, event: DragEvent): void {
    if (!this.canEdit()) {
      return;
    }
    this.dragFrom.set(index);
    event.dataTransfer?.setData('text/plain', String(index));
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
    }
  }

  onDragOver(index: number, event: DragEvent): void {
    if (this.dragFrom() === null || !this.canEdit()) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move';
    }
    this.dropOver.set(index);
  }

  onDrop(index: number, event: DragEvent): void {
    event.preventDefault();
    const from = this.dragFrom();
    this.dragFrom.set(null);
    this.dropOver.set(null);
    if (from === null || !this.canEdit()) {
      return;
    }
    this.persist(reorderWidgets(this.widgets(), from, index));
  }

  onDragEnd(): void {
    this.dragFrom.set(null);
    this.dropOver.set(null);
  }

  private persist(widgets: DashboardWidget[]): void {
    const current = this.dashboard();
    if (!current || !this.canEdit() || this.deleting() === current.id) {
      return;
    }
    const normalized = widgetsFromSettings({ widgets });
    this.widgets.set(normalized);
    this.update({ ...current, widgets: normalized });
  }
  private update(next: Dashboard) {
    this.dashboard.set(next);
    this.dashboardService.persist(next);
  }
}
