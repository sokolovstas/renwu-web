import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageComponent, RwSidebarService } from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwDatePipe,
  RwModalService,
} from '@renwu/components';
import {
  Issue,
  IssueTableService,
  injectIssueUpdates,
  refreshOn,
  IssuesStatusBarComponent,
  ListOptions,
  Milestone,
  RwDataService,
  RwIssueService,
  RwIssueTableComponent,
  RwQueryBuilderService,
  RwSearchService,
} from '@renwu/core';
import {
  distinctUntilChanged,
  defer,
  merge,
  map,
  switchMap,
  of,
  catchError,
  throwIfEmpty,
  Subject,
  startWith,
} from 'rxjs';
import { AddMilestoneComponent } from '../add-milestone/add-milestone.component';
import { dateValue } from '../milestone-date';
import { ProjectService } from '../project.service';

@Component({
  selector: 'renwu-projects-milestone',
  standalone: true,
  imports: [
    AsyncPipe,
    RwPageComponent,
    RwDatePipe,
    RwButtonComponent,
    RwIssueTableComponent,
    IssuesStatusBarComponent,
    TranslocoPipe,
  ],
  providers: [RwQueryBuilderService, RwSearchService, IssueTableService],
  templateUrl: './milestone.component.html',
  styleUrl: './milestone.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MilestoneComponent {
  queryBuilderService = inject(RwQueryBuilderService);
  sidebarService = inject(RwSidebarService);
  issueTableService = inject(IssueTableService);
  issueService = inject(RwIssueService);
  dataService = inject(RwDataService);
  searchService = inject(RwSearchService);
  projectService = inject(ProjectService);
  modalService = inject(RwModalService);
  router = inject(Router);
  private readonly updates = injectIssueUpdates();
  readonly reload = new Subject<void>();
  readonly milestone = toSignal(
    inject(ActivatedRoute).paramMap.pipe(
      map((p) => p.get('id')),
      distinctUntilChanged(),
      switchMap((id) =>
        defer(() => this.dataService.getMilestone(id)).pipe(
          throwIfEmpty(),
          map((item) => (item?.title ? item : null)),
          catchError(() => of(null)),
          refreshOn(merge(this.reload, this.updates())),
          startWith(undefined),
        ),
      ),
    ),
  );
  readonly currentProject = toSignal(this.projectService.currentProject);
  readonly target = computed(() => dateValue(this.milestone()?.date));
  readonly baseQuery = computed(() => {
    const milestone = this.milestone();
    const key = milestone?.container?.key || this.currentProject()?.key;
    if (!milestone?.title || !key) return '';
    const quote = (value: string) => '"' + value.replaceAll('"', '""') + '"';
    return (
      'milestones=' + quote(milestone.title) + ' AND project=' + quote(key)
    );
  });
  readonly setListOptionsFromQuery = effect(() =>
    this.searchService.updateQuery(this.baseQuery()),
  );
  readonly results = this.issueTableService.watch(this.searchService);

  listOptions = toSignal(this.searchService.listOptions);

  edit(milestone: Milestone) {
    const modal = this.modalService.add(AddMilestoneComponent, { milestone });
    modal.changed.subscribe(() => this.reload.next());
  }
  issueClick(issue: Issue) {
    this.sidebarService.currentTask.next(issue);
  }
  filterByBar(value: { id: string; title?: string; label?: string }) {
    this.searchService.filterByBar(
      this.searchService.listOptions.getValue().group.field,
      value,
    );
  }
  updateListOptions(value: ListOptions) {
    this.searchService.updateListOptions(value);
  }
  resetFilter(): void {
    this.searchService.updateQuery(this.baseQuery());
  }
  async addTaskToMilestone() {
    await this.router.navigate([{ outlets: { section: ['task', 'new'] } }]);
    setTimeout(async () => {
      this.issueService.updateFromTemplate({
        container: this.currentProject(),
        milestones: [this.milestone()],
      });
    });
  }
}
