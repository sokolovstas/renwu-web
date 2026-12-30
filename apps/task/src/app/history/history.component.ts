import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RwButtonComponent } from '@renwu/components';
import { IssueHistoryItemComponent } from '@renwu/core';
import { TaskSectionDataService } from '../task-sections/task-section-data.service';

@Component({
  selector: 'renwu-task-history',
  standalone: true,
  imports: [
    AsyncPipe,
    IssueHistoryItemComponent,
    TranslocoPipe,
    RwButtonComponent,
  ],
  templateUrl: './history.component.html',
  styleUrl: './history.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HistoryComponent {
  readonly sections = inject(TaskSectionDataService);
}
