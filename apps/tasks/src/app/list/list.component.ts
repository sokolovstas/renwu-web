import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageComponent, RwSidebarService } from '@renwu/app-ui';
import { RwButtonComponent, RwModalService } from '@renwu/components';

import {
  Issue,
  IssueTableService,
  IssuesStatusBarComponent,
  ListOptions,
  QueryBuilderComponent,
  RwDataService,
  RwIssueTableComponent,
  RwQueryBuilderService,
  RwSearchService,
  SavedSearchQuery,
} from '@renwu/core';
import { map, switchMap, tap } from 'rxjs';
import { SaveFilterComponent } from '../save-filter/save-filter.component';

@Component({
  selector: 'renwu-tasks-list',
  standalone: true,
  imports: [
    IssuesStatusBarComponent,
    AsyncPipe,
    RwPageComponent,
    RwIssueTableComponent,
    RouterLink,
    QueryBuilderComponent,
    RwButtonComponent,
    TranslocoPipe,
  ],
  providers: [IssueTableService],
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ListComponent {
  sidebarService = inject(RwSidebarService);
  dataService = inject(RwDataService);
  searchService = inject(RwSearchService);
  queryBuilderService = inject(RwQueryBuilderService);
  issueTableService = inject(IssueTableService);
  modalService = inject(RwModalService);
  router = inject(Router);
  route = inject(ActivatedRoute);

  listOptions = toSignal(this.searchService.listOptions);
  query = toSignal(
    this.route.data.pipe(
      map((data) => data['filter'] as SavedSearchQuery),
      tap((query) => this.searchService.setListOptions(new ListOptions(query))),
    ),
  );

  queryString = computed(() => this.listOptions()?.queryString || '');
  isDirty = computed(() => {
    const saved = this.query();
    const current = this.queryString();
    if (!saved) {
      return !!current;
    }
    return (saved.query_string || '') !== current;
  });

  readonly results = this.issueTableService.watch(this.searchService);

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
  updateQuery(value: string) {
    this.searchService.updateQuery(value);
  }
  resetFilter() {
    this.searchService.setListOptions(new ListOptions(this.query()));
  }

  saveFilter(): void {
    const current = this.query();
    const modal = this.modalService.add(SaveFilterComponent, {
      filter: current,
      queryString: this.queryString(),
    });
    modal.saved
      .pipe(
        switchMap((filter: SavedSearchQuery) =>
          current?.id
            ? this.dataService.saveSearchQuery(current.id, filter)
            : this.dataService.addSearchQuery(filter),
        ),
        tap(() => {
          this.searchService.updateSaved.next();
          this.modalService.close();
        }),
      )
      .subscribe((saved) => {
        if (!current?.id && saved.id) {
          void this.router.navigate(['../', saved.id], {
            relativeTo: this.route,
          });
        }
      });
    modal.deleted
      .pipe(
        switchMap((id) => this.dataService.deleteSearchQuery(id)),
        tap(() => {
          this.searchService.updateSaved.next();
          this.modalService.close();
        }),
      )
      .subscribe(() => {
        void this.router.navigate(['..'], { relativeTo: this.route });
      });
  }
}
