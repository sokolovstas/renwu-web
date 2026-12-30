import { TestBed } from '@angular/core/testing';
import { RwDataService, RwIssueService } from '@renwu/core';
import { firstValueFrom } from 'rxjs';
import { createRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';
import { TaskSectionDataService } from './task-section-data.service';

describe('TaskSectionDataService', () => {
  it('counts usable links in single and repeated fields, preserving other values as text', async () => {
    const { mock } = createRwIssueServiceShellMock({
      external_links: { jira: 'https://tracker.test/P-1' },
      custom_fields: {
        mentioned_on: [
          { title: 'A', url: ' https://example.test/a ' },
          { summary: 'B', url: 'http://example.test/b' },
          { title: 'No URL' },
          { title: 'Invalid', url: 'xyz' },
          { title: 'Unsafe', url: 'javascript:alert(1)' },
          null,
        ],
        docs: { url: 'https://example.test/docs' },
        priority: 0,
        flag: false,
        empty: [],
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: RwIssueService, useValue: mock },
        { provide: RwDataService, useValue: {} },
      ],
    });
    const view = await firstValueFrom(
      TestBed.inject(TaskSectionDataService).customFields$,
    );
    expect(view.linkCount).toBe(3);
    expect(view.fields.map((field) => field.key)).toEqual([
      'mentioned_on',
      'docs',
      'priority',
      'flag',
    ]);
    expect(view.fields[0].links.map((item) => item.url)).toEqual([
      'https://example.test/a',
      'http://example.test/b',
      '',
      '',
      '',
    ]);
    expect(view.fields.slice(2).map((field) => field.text)).toEqual([
      '0',
      'false',
    ]);
  });
});
