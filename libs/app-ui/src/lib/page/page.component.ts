import {
  ChangeDetectionStrategy,
  Component,
  Input,
  ViewEncapsulation,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { RwIconComponent } from '@renwu/components';
import { RwSidebarButtonComponent } from '../sidebar-navigation/sidebar-button.component';

@Component({
  selector: 'renwu-page',
  standalone: true,
  imports: [RouterLink, RwIconComponent, RwSidebarButtonComponent],
  templateUrl: './page.component.html',
  styleUrl: './page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class RwPageComponent {
  @Input()
  title: string;

  @Input()
  breadcrumbs: { title: string; url?: string }[];

  @Input()
  hideTitle: boolean;

  @Input()
  fixedHeader: boolean;

  @Input()
  noPadding: boolean;
}
