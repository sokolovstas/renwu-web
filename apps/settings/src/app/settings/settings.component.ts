import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageWithSidebarComponent } from '@renwu/app-ui';

import { IconName, RwIconComponent } from '@renwu/components';
import { RW_CORE_SETTINGS, RwInstanceAccess } from '@renwu/core';

@Component({
  selector: 'renwu-settings-settings',
  standalone: true,
  imports: [
    RwIconComponent,
    RouterOutlet,
    RouterLink,
    RwPageWithSidebarComponent,
    RouterLinkActive,
    TranslocoPipe,
  ],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsComponent {
  private readonly access = inject(RwInstanceAccess);
  private readonly sections: {
    key: string;
    route: string;
    icon: IconName;
    separate?: boolean;
  }[] = [
    { key: 'instances', route: 'instances', icon: 's-project' },
    { key: 'users', route: 'users', icon: 'team' },
    { separate: true, key: 'types', route: 'dictionary/type', icon: 'list' },
    { key: 'statuses', route: 'dictionary/status', icon: 'circle-1' },
    {
      key: 'priorities',
      route: 'dictionary/priority',
      icon: 'keyboard_arrow_up',
    },
    { key: 'resolutions', route: 'dictionary/resolution', icon: 'check' },
    { key: 'workflows', route: 'workflows', icon: 'link' },
    { separate: true, key: 'jira', route: 'jira', icon: 'jira' },
    { key: 'ai', route: 'ai', icon: 'tune' },
  ];
  readonly links = computed(() =>
    this.sections.filter(({key}) => {
      if (key === 'instances') return this.access.instances();
      if (key === 'jira') return this.access.jira();
      if (key === 'ai') return this.access.ai();
      return true;
    }),
  );
  readonly billingLink = inject(RW_CORE_SETTINGS).siteBillingUrl;
}
