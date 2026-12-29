import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageWithSidebarComponent } from '@renwu/app-ui';
import { RwButtonComponent, RwIconComponent } from '@renwu/components';
import { DashboardService } from '../dashboard.service';

@Component({
  selector: 'renwu-dashboard-shell',
  standalone: true,
  imports: [
    RwPageWithSidebarComponent,
    RouterLink,
    RouterOutlet,
    TranslocoPipe,
    RwButtonComponent,
    RwIconComponent,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  readonly dashboardService = inject(DashboardService);
  private readonly router = inject(Router);

  readonly creating = signal(false);
  readonly failed = signal(false);
  constructor() {
    this.dashboardService
      .loadAll()
      .pipe(takeUntilDestroyed())
      .subscribe({ error: () => this.failed.set(true) });
  }

  createDashboard(): void {
    if (this.creating()) return;
    this.failed.set(false);
    this.creating.set(true);
    this.dashboardService.create().subscribe({
      error: () => {
        this.creating.set(false);
        this.failed.set(true);
      },
      next: (created) => {
        this.creating.set(false);
        if (created.id) {
          void this.router.navigate(['/dashboard', created.id]);
        }
      },
    });
  }
}
