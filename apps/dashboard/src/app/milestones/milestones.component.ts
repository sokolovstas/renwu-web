import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  RwButtonComponent,
  RwDatePipe,
  RwIconComponent,
} from '@renwu/components';
import {
  Subject,
  catchError,
  distinctUntilChanged,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { DashboardMilestonesService } from './dashboard-milestones.service';

@Component({
  selector: 'renwu-dashboard-milestones',
  standalone: true,
  imports: [
    RouterLink,
    TranslocoPipe,
    RwButtonComponent,
    RwIconComponent,
    RwDatePipe,
  ],
  templateUrl: './milestones.component.html',
  styleUrl: './milestones.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MilestonesComponent {
  readonly ids = input.required<string[]>();
  private service = inject(DashboardMilestonesService);
  private reload = new Subject<void>();
  refresh() {
    this.service.invalidateDirectory();
    this.reload.next();
  }
  readonly rows = toSignal(
    toObservable(this.ids).pipe(
      distinctUntilChanged(
        (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
      ),
      switchMap((ids) =>
        this.reload.pipe(
          startWith(undefined),
          switchMap(() =>
            this.service.tracked(ids).pipe(
              catchError(() => of([])),
              startWith(null),
            ),
          ),
        ),
      ),
    ),
  );
}
