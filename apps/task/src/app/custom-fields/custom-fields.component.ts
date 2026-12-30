import { AsyncPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TaskSectionDataService } from '../task-sections/task-section-data.service';

@Component({
  selector: 'renwu-task-custom-fields',
  standalone: true,
  imports: [AsyncPipe, TranslocoPipe],
  templateUrl: './custom-fields.component.html',
  styleUrl: './custom-fields.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CustomFieldsComponent {
  readonly customFields$ = inject(TaskSectionDataService).customFields$;
}
