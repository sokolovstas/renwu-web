import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwPageComponent,
  RwDirectoryComponent,
  RwDirectoryItem,
  directoryAccessBadge,
} from '@renwu/app-ui';
import { RwButtonComponent, RwModalService } from '@renwu/components';
import { RwDataService, RwSearchService } from '@renwu/core';
import { exhaustMap, map, tap } from 'rxjs';
import { SaveFilterComponent } from '../save-filter/save-filter.component';

@Component({
  selector: 'renwu-tasks-filters-list',
  standalone: true,
  imports: [
    AsyncPipe,
    RwPageComponent,
    RouterLink,
    RwDirectoryComponent,
    RwButtonComponent,
    TranslocoPipe,
  ],
  templateUrl: './filters-list.component.html',
  styleUrl: './filters-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FiltersListComponent {
  private readonly searchService = inject(RwSearchService);
  private readonly dataService = inject(RwDataService);
  private readonly modalService = inject(RwModalService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly queries = this.searchService.savedQueries.pipe(
    map((list) =>
      list.map(
        (item): RwDirectoryItem => ({
          id: item.id,
          title: item.title || item.query_string || item.id,
          detail: item.title ? item.query_string : '',
          badge: directoryAccessBadge(item.shared),
        }),
      ),
    ),
  );

  addFilter(): void {
    const modal = this.modalService.add(SaveFilterComponent, {
      filter: null,
      queryString: 'closed="false"',
    });
    modal.saved
      .pipe(
        exhaustMap((filter) => this.dataService.addSearchQuery(filter)),
        tap(() => {
          this.searchService.updateSaved.next();
          this.modalService.close();
        }),
      )
      .subscribe((created) => {
        void this.router.navigate([created.id], {
          relativeTo: this.route.parent,
        });
      });
  }
}
