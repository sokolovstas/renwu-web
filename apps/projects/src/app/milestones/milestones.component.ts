import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwCheckboxComponent,
  RwDatePipe,
  RwIconComponent,
  RwModalService,
  RwSortTableDirective,
  RwSortTableRowDirective,
  RwSortTableRowHandlerDirective,
} from '@renwu/components';
import {
  Milestone,
  ResultOK,
  RwContainerService,
  RwDataService,
  RwWebsocketService,
} from '@renwu/core';
import {
  EMPTY,
  Subject,
  catchError,
  distinctUntilChanged,
  filter,
  finalize,
  map,
  merge,
  of,
  startWith,
  switchMap,
  takeUntil,
  throwIfEmpty,
} from 'rxjs';
import { AddMilestoneComponent } from '../add-milestone/add-milestone.component';
import { ProjectService } from '../project.service';

function dateValue(date: string): string | null {
  // Go serializes a missing time as 0001-01-01T00:00:00Z.
  return date && Date.parse(date) >= 0 ? date : null;
}

function milestoneRow(item: Milestone) {
  const target = dateValue(item.date);
  const forecast = dateValue(item.date_calc);
  const total = Math.max(0, item.childs_total || 0);
  const done = Math.min(total, Math.max(0, item.childs_resolved || 0));
  return {
    item,
    target,
    forecast,
    total,
    done,
    percent: total ? Math.round((100 * done) / total) : 0,
    late: !!(
      target &&
      forecast &&
      !item.archived &&
      new Date(forecast).setHours(0, 0, 0, 0) >
        new Date(target).setHours(0, 0, 0, 0)
    ),
  };
}

@Component({
  selector: 'renwu-projects-milestones',
  standalone: true,
  imports: [
    RwCheckboxComponent,
    RwPageComponent,
    RwButtonComponent,
    RouterLink,
    RwSortTableDirective,
    RwSortTableRowDirective,
    RwDatePipe,
    RwSortTableRowHandlerDirective,
    FormsModule,
    RwIconComponent,
    TranslocoPipe,
  ],
  templateUrl: './milestones.component.html',
  styleUrl: './milestones.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MilestonesComponent {
  private readonly containerService = inject(RwContainerService);
  private readonly projectService = inject(ProjectService);
  private readonly modalService = inject(RwModalService);
  private readonly dataService = inject(RwDataService);
  private readonly ws = inject(RwWebsocketService);
  private readonly destroy = inject(DestroyRef);

  readonly currentProject = toSignal(this.projectService.currentProject);
  readonly showArchived = signal(false);
  readonly reload = new Subject<void>();
  readonly saving = signal(false);
  readonly orderFailed = signal(false);
  readonly items = signal<Milestone[] | null | undefined>(undefined);
  readonly rows = computed(() =>
    (this.items() ?? [])
      .filter((m) => this.showArchived() || !m.archived)
      .map(milestoneRow),
  );

  constructor() {
    this.projectService.currentProject
      .pipe(
        map((project) => project?.id),
        distinctUntilChanged(),
        switchMap((id) => {
          this.items.set(undefined);
          this.orderFailed.set(false);
          if (!id) return EMPTY;
          return merge(
            this.reload,
            this.ws.onContainerEvent([id], ['container_milestone_update']),
          ).pipe(
            startWith(undefined),
            switchMap(() => {
              if (this.items() === null) this.items.set(undefined);
              return this.containerService.getMilestones(id).pipe(
                throwIfEmpty(),
                catchError(() => of(null)),
              );
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((items) => this.items.set(items));
  }

  move(from: number, to: number) {
    const projectId = this.currentProject()?.id;
    const before = this.items();
    const visible = this.rows().map((row) => row.item);
    if (
      !before ||
      !projectId ||
      this.saving() ||
      from === to ||
      !visible[from] ||
      !visible[to]
    )
      return;

    // Keep hidden archived milestones in their original slots in the server's full order.
    visible.splice(to, 0, visible.splice(from, 1)[0]);
    let index = 0;
    const ordered = before.map((item) =>
      item.archived && !this.showArchived() ? item : visible[index++],
    );
    this.items.set(ordered);
    this.saving.set(true);
    this.orderFailed.set(false);
    this.dataService
      .sortMilestones(projectId, {
        sort: ordered.map(({ id }, i) => ({
          id,
          sort: Number.MAX_SAFE_INTEGER - i,
        })),
      })
      .pipe(
        filter((response) => response?.result === ResultOK),
        throwIfEmpty(),
        takeUntil(
          this.projectService.currentProject.pipe(
            filter((project) => project?.id !== projectId),
          ),
        ),
        takeUntilDestroyed(this.destroy),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: () => this.reload.next(),
        error: () => {
          if (this.items() === ordered) this.items.set(before);
          this.orderFailed.set(true);
        },
      });
  }

  edit(milestone?: Milestone) {
    const modal = this.modalService.add(AddMilestoneComponent, {
      milestone: milestone ?? { container: this.currentProject() },
    });
    modal.added
      .pipe(
        switchMap((data) =>
          milestone
            ? this.projectService.saveMilestone(data)
            : this.projectService.addMilestone(data),
        ),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe(() => {
        this.modalService.close();
        this.reload.next();
      });
  }
}
