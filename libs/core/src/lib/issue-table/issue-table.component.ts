import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  ElementRef,
  Injector,
  afterNextRender,
  Input,
  Output,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwPagerComponent,
  RwSelectComponent,
  RwButtonComponent,
  RwDatePipe,
  RwDurationToStringPipe,
  RwModalService,
  RwSortTableColumnDirective,
  RwSortTableColumnHeadDirective,
  RwSortTableDirective,
  RwSortTableRowDirective,
} from '@renwu/components';
import { AvatarComponent } from '../avatar/avatar.component';
import { IssueAssigneesComponent } from '../issue/fields/assignees/assignees.component';
import { IssueMilestonesComponent } from '../issue/fields/milestones/milestones.component';
import { IssuePriorityComponent } from '../issue/fields/priority/priority.component';
import { IssueStatusComponent } from '../issue/fields/status/status.component';
import { IssueTypeComponent } from '../issue/fields/type/type.component';
import { Issue } from '../issue/issue.model';
import { ListOptions } from '../search/sort.model';
import { HeaderColumnComponent } from './header-column/header-column.component';
import { ListExporterComponent } from './list-exporter/list-exporter.component';

@Component({
  selector: 'renwu-issue-table',
  host: { '[class.fixed]': 'fixedHeader' },
  standalone: true,
  imports: [
    FormsModule,
    HeaderColumnComponent,
    RwSortTableRowDirective,
    RwSortTableDirective,
    RwSortTableColumnHeadDirective,
    RwSortTableColumnDirective,
    IssueStatusComponent,
    IssuePriorityComponent,
    IssueTypeComponent,
    RwDurationToStringPipe,
    IssueAssigneesComponent,
    IssueMilestonesComponent,
    RwDatePipe,
    RwPagerComponent,
    RwSelectComponent,
    RwButtonComponent,
    AvatarComponent,
    TranslocoPipe,
  ],
  templateUrl: './issue-table.component.html',
  styleUrl: './issue-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RwIssueTableComponent {
  modal = inject(RwModalService);

  @Input()
  issues: Issue[] = [];
  @Input() pageSize = 50;
  private pageIndex = 0;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected changePage(page: number): void {
    this.page = page;
    afterNextRender(
      () => {
        const host = this.host.nativeElement;
        host.scrollIntoView({ block: 'start' });
        host
          .querySelector<HTMLElement>('.renwu-issue-table__body-wrapper')
          ?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
  get page(): number {
    return Math.min(
      this.pageIndex,
      Math.max(0, Math.ceil((this.issues?.length || 0) / this.pageSize) - 1),
    );
  }
  set page(value: number) {
    this.pageIndex = value;
  }
  get visibleIssues(): Issue[] {
    if (this.issues?.length <= this.pageSize) return this.issues || [];
    const start = this.page * this.pageSize;
    return this.issues?.slice(start, start + this.pageSize) || [];
  }
  groupBy(field: string): void {
    if (!field || field === this.listOptions.group?.field) return;
    this.updateListOptions({ ...this.listOptions, group: { field } });
  }
  openFromKey(issue: Issue, event: KeyboardEvent): void {
    if (
      event.key === 'Enter' &&
      event.target === event.currentTarget &&
      !event.repeat &&
      !event.defaultPrevented
    ) {
      event.preventDefault();
      this.clicked.emit(issue);
    }
  }

  @Input()
  groupable: boolean;

  @Input()
  sortable: boolean;

  @Input()
  fixedHeader: boolean;

  @Input()
  showExport = false;

  @Output()
  clicked = new EventEmitter<Issue>();

  @Output()
  listOptionsChange = new EventEmitter<ListOptions>();

  @Input()
  listOptions: ListOptions = new ListOptions();

  updateListOptions(value: ListOptions) {
    this.listOptionsChange.next({ ...this.listOptions, ...value });
  }
  openExporter() {
    const modal = this.modal.add(ListExporterComponent, {});
    modal.list = this.issues;
  }
}
