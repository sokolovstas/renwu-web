import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
  isActive,
  Router,
} from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageWithSidebarComponent, RwSidebarService } from '@renwu/app-ui';
import { RwSearchService } from '@renwu/core';

@Component({
  selector: 'renwu-tasks-main',
  standalone: true,
  imports: [
    RwPageWithSidebarComponent,
    RouterLink,
    RouterLinkActive,
    AsyncPipe,
    RouterOutlet,
    TranslocoPipe,
  ],
  templateUrl: './main.component.html',
  styleUrl: './main.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainComponent {
  readonly indexOpen = isActive('/task/list', inject(Router), {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  });
  sidebarService = inject(RwSidebarService);
  searchService = inject(RwSearchService);
  queries = this.searchService.savedQueries;

  filterClick() {
    this.sidebarService.scrollToMain();
  }
}
