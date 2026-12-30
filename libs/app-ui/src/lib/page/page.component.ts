import {
  ChangeDetectionStrategy,
  Component,
  Input,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent, RwIconComponent } from '@renwu/components';
import { RwSidebarService } from '../sidebar.service';

@Component({
  selector: 'renwu-page',
  standalone: true,
  imports: [RouterLink, RwIconComponent, RwButtonComponent, TranslocoPipe],
  templateUrl: './page.component.html',
  styleUrl: './page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class RwPageComponent {
  sidebarService = inject(RwSidebarService);
  @Input()
  title: string;

  @Input()
  breadcrumbs: { title: string; url?: string; showSidebar?: boolean }[];

  @Input()
  hideTitle: boolean;

  @Input()
  fixedHeader: boolean;

  @Input()
  noPadding: boolean;
  action(b: { title: string; url?: string; showSidebar?: boolean }) {
    if (b?.showSidebar) {
      this.sidebarService.scrollToSidebar();
    }
  }
}
