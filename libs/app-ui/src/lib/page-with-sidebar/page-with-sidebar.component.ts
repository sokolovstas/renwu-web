import {
  ChangeDetectionStrategy,
  Component,
  Input,
  inject,
} from '@angular/core';
import { RwSidebarService } from '../sidebar.service';

@Component({
  selector: 'renwu-page-with-sidebar',
  standalone: true,
  imports: [],
  templateUrl: './page-with-sidebar.component.html',
  styleUrl: './page-with-sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(click)': 'onLinkClick($event)' },
})
export class RwPageWithSidebarComponent {
  private readonly sidebar = inject(RwSidebarService);

  @Input()
  sidebarClass: string;

  // Angular skips navigation to the current URL, so the shell receives no
  // NavigationEnd to bring the content back into view on a phone.
  protected onLinkClick(event: MouseEvent): void {
    if (
      window.innerWidth < 852 &&
      event.button === 0 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey &&
      event.target instanceof Element &&
      event.target.closest('.app-second-sidebar a[aria-current="page"]')
    ) {
      this.sidebar.scrollToMain();
    }
  }
}
