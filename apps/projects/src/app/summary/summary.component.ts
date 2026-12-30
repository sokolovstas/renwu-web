import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import { RwDatePipe, RwIconComponent } from '@renwu/components';
import { RwContainerService } from '@renwu/core';
import { map, switchMap } from 'rxjs';
import { BacklogComponent } from '../backlog/backlog.component';
import { dateValue } from '../milestone-date';
import { ProjectService } from '../project.service';

@Component({
  selector: 'renwu-projects-summary',
  standalone: true,
  imports: [
    RwPageComponent,
    AsyncPipe,
    BacklogComponent,
    RwIconComponent,
    RouterLink,
    TranslocoPipe,
    RwDatePipe,
  ],
  templateUrl: './summary.component.html',
  styleUrl: './summary.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SummaryComponent {
  private containerService = inject(RwContainerService);
  private projectService = inject(ProjectService);

  currentProject = this.projectService.currentProject;
  milestones = this.projectService.currentProject.pipe(
    switchMap((container) =>
      this.containerService.getMilestones(container.id, false),
    ),
    map((items) =>
      (items ?? [])
        .filter((item) => !item.archived)
        .map((item) => ({
          ...item,
          date: dateValue(item.date),
          date_calc: dateValue(item.date_calc),
          isDue: this.containerService.isMilestoneExceededDeadline(item),
        }))
        .sort((a, b) => {
          if (!a.date || !b.date) return Number(!!b.date) - Number(!!a.date);
          return Date.parse(a.date) - Date.parse(b.date);
        }),
    ),
  );
}
