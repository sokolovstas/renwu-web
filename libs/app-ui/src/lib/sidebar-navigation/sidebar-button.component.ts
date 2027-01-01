import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  inject,
  input,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent } from '@renwu/components';
import { RwSidebarService } from '../sidebar.service';

/** A dedicated touch target, separate from titles and router links. */
@Component({
  selector: 'renwu-sidebar-button',
  standalone: true,
  imports: [RwButtonComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <rw-button
      typeButton="quiet"
      iconClass="menu"
      iconSize="large"
      [attr.aria-label]="label() || ('navigation' | transloco)"
      [attr.aria-controls]="controls()"
      [timeout]="0"
      (clicked)="sidebar.scrollToSidebar()"
    />
  `,
  styles: `
    renwu-sidebar-button {
      display: none;
      flex: none;
      width: 40px;
      height: 40px;
      color: var(--black);
    }
    renwu-sidebar-button > rw-button {
      width: 100%;
      height: 100%;
    }
    @media (width < 852px) {
      .app-second-sidebar:not(.hidden):not(:empty)
        + .app-main-content
        renwu-sidebar-button {
        display: inline-flex;
      }
    }
  `,
})
export class RwSidebarButtonComponent {
  protected readonly sidebar = inject(RwSidebarService);
  readonly label = input<string>();
  readonly controls = input<string>();
}
