import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  RwIssueService,
  RwSettingsService,
  TaskDetailLayoutFieldKey,
  taskDetailSectionFieldKey,
} from '@renwu/core';
import { map, merge } from 'rxjs';
import { TaskSectionConfig } from '../task-sections/task-section.model';

@Injectable({ providedIn: 'root' })
export class TaskDetailVisibilityService {
  private readonly issueService = inject(RwIssueService);
  private readonly settings = inject(RwSettingsService);
  private readonly container = this.issueService.issueForm.controls.container;

  // A board draft may reset the form silently. Layout changes must also refresh
  // consumers when the current project's id stays the same.
  readonly getContainerId = toSignal(
    merge(
      this.issueService.issue,
      this.container.valueChanges,
      this.settings.user.updated,
    ).pipe(map(() => this.container.value?.id)),
    { initialValue: this.container.value?.id, equal: () => false },
  );

  isVisible(field: TaskDetailLayoutFieldKey): boolean {
    return this.settings.user.isTaskDetailFieldVisible(
      this.getContainerId(),
      field,
    );
  }

  filterSections(sections: TaskSectionConfig[]): TaskSectionConfig[] {
    return sections.filter((section) =>
      this.isVisible(taskDetailSectionFieldKey(section.element)),
    );
  }
}
