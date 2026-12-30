import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RwIssueService, RwSettingsService } from '@renwu/core';
import { Subject } from 'rxjs';
import { createRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';
import { TaskDetailVisibilityService } from './task-detail-visibility.service';
import { resolveSectionMeta } from '../task-sections/task-section.model';

describe('Task layout preferences', () => {
  it('follows project edits, silent draft resets and settings updates in the same project', () => {
    const { mock, issue$ } = createRwIssueServiceShellMock();
    const updated = new Subject<void>();
    const hidden = new Set(['status', 'section:renwu-task-custom-fields']);
    const user = {
      updated,
      isTaskDetailFieldVisible: (id: string, field: string) =>
        id !== 'c1' || !hidden.has(field),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: RwIssueService, useValue: mock },
        { provide: RwSettingsService, useValue: { user } },
      ],
    });
    const layout = TestBed.inject(TaskDetailVisibilityService);
    const visible = computed(() => layout.isVisible('status'));
    const section = { element: 'renwu-task-custom-fields' };
    expect(visible()).toBe(false);
    expect(layout.filterSections([section])).toEqual([]);
    expect(resolveSectionMeta(section)).toEqual({
      icon: 'external',
      titleKey: 'task.custom-fields',
    });
    mock.issueForm.patchValue({ container: { id: 'c2' } });
    expect(visible()).toBe(true);
    expect(layout.filterSections([section])).toEqual([section]);
    mock.issueForm.patchValue(
      { container: { id: 'c1' } },
      { emitEvent: false },
    );
    issue$.next(issue$.value);
    expect(visible()).toBe(false);
    hidden.clear();
    updated.next();
    expect(visible()).toBe(true);
  });
});
