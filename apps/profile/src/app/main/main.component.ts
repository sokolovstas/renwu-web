import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwInstanceAccess } from '@renwu/core';
import { RwIconComponent } from '@renwu/components';
import { RwPageWithSidebarComponent } from '@renwu/app-ui';

@Component({
  selector: 'renwu-profile-main',
  standalone: true,
  imports: [
    RwIconComponent,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    RwPageWithSidebarComponent,
    TranslocoPipe,
  ],
  templateUrl: './main.component.html',
  styleUrl: './main.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainComponent {
  readonly access = inject(RwInstanceAccess);
}
