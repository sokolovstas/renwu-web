import { TestBed } from '@angular/core/testing';
import { IssueChilds, RwDataService, RwIssueService } from '@renwu/core';
import { Subject, firstValueFrom, of } from 'rxjs';
import { createRwIssueServiceShellMock } from '../../testing/task-rw-issue-service.mock';
import { TaskSectionDataService } from './task-section-data.service';

describe('TaskSectionDataService', () => {
  it('shares child lists, reloads after mutations and cancels stale results on navigation', () => {
    const { mock, issue$ } = createRwIssueServiceShellMock();
    const delayed = new Subject<IssueChilds>();
    const api = {
      getChildIssues: jest
        .fn()
        .mockReturnValueOnce(of({ childs: [{ key: 'P-2' }] }))
        .mockReturnValueOnce(of({ childs: [] }))
        .mockReturnValueOnce(delayed)
        .mockReturnValueOnce(of({ childs: [{ key: 'P-5' }] })),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: RwIssueService, useValue: mock },
        { provide: RwDataService, useValue: api },
      ],
    });
    const data = TestBed.inject(TaskSectionDataService);
    const badge = jest.fn();
    const list = jest.fn();
    const first = data.children$.subscribe(badge);
    const second = data.children$.subscribe(list);
    expect(api.getChildIssues).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenLastCalledWith({
      state: 'ready',
      data: { childs: [{ key: 'P-2' }] },
    });
    data.reloadChildren.next('1');
    expect(badge).toHaveBeenLastCalledWith({
      state: 'ready',
      data: { childs: [] },
    });
    issue$.next({ id: '2' });
    expect(badge).toHaveBeenLastCalledWith({ state: 'loading' });
    issue$.next({ id: '3' });
    data.reloadChildren.next('1');
    expect(delayed.observed).toBe(false);
    expect(api.getChildIssues).toHaveBeenCalledTimes(4);
    expect(badge).toHaveBeenLastCalledWith({
      state: 'ready',
      data: { childs: [{ key: 'P-5' }] },
    });
    issue$.next({ id: 'new' });
    expect(list).toHaveBeenLastCalledWith({ state: 'new' });
    expect(api.getChildIssues).toHaveBeenCalledTimes(4);
    first.unsubscribe();
    second.unsubscribe();
  });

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
