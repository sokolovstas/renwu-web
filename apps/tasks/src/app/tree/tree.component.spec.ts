import { of, EMPTY, Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { Issue, RwDataService } from '@renwu/core';
import { TreeComponent } from './tree.component';
import { buildTreeRows, visibleTreeRows } from './tree-rows';

const current = { id: 'p', key: 'PRJ', title: 'One' };

describe('Task tree', () => {
  it('folds just the selected branch and keeps the project total stable', () => {
    const rows = buildTreeRows(current, [
      { id: 'a', childs: [{ id: 'b', childs: [{ id: 'c' }] }] },
      { id: 'd' },
    ]);
    expect(rows.map((r) => r.depth)).toEqual([0, 1, 2, 3, 1]);
    expect(rows[0].children).toBe(4);
    expect(
      visibleTreeRows(rows, new Set(['p/a'])).map((row) => row.id),
    ).toEqual(['project-p', 'p/a', 'p/d']);
    expect(visibleTreeRows(rows, new Set(['project-p']))).toHaveLength(1);
    expect(visibleTreeRows(rows, new Set())).toEqual(rows);
  });
  it('handles deep, repeated or malformed branches without recursing', () => {
    const root: Issue = { id: '0' };
    let parent = root;
    for (let i = 1; i < 3000; i++) {
      const child = { id: i.toString() };
      parent.childs = [child];
      parent = child;
    }
    parent.childs = [root];
    const rows = buildTreeRows(current, [root, root]);
    expect(rows).toHaveLength(3001);
    expect(rows.at(-1).depth).toBe(3000);
    expect(buildTreeRows(current, [])).toEqual([]);
  });

  it('keeps matching projects on partial failure and cancels obsolete filters', async () => {
    const params = new Subject<ReturnType<typeof convertToParamMap>>();
    const old = new Subject<unknown>();
    const getTree = jest
      .fn()
      .mockReturnValueOnce(old)
      .mockReturnValueOnce(EMPTY)
      .mockReturnValueOnce(of([{ issues: [{ id: 'a' }] }]))
      .mockReturnValueOnce(EMPTY);
    TestBed.configureTestingModule({
      imports: [TreeComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        {
          provide: RwDataService,
          useValue: {
            getContainers: () =>
              of([current, { id: 'b', key: 'B', title: 'Other' }]),
            getContainerIssueTreeGrouped: getTree,
            getSearchQuery: () => of({ query_string: 'closed = false' }),
          },
        },
      ],
    }).overrideComponent(TreeComponent, { set: { template: '', imports: [] } });
    const tree = TestBed.createComponent(TreeComponent).componentInstance;
    params.next(convertToParamMap({ query_hash: 'abc' }));
    expect(getTree).toHaveBeenCalledWith(
      'p',
      'none',
      expect.objectContaining({ hierarchy: 'subtasks', q: 'closed = false' }),
    );
    params.next(convertToParamMap({ q: 'status="Review"' }));
    expect(old.observed).toBe(false);
    expect(tree['count']()).toBe(1);
    expect(tree['unavailable']()).toEqual(['B']);
    params.next(convertToParamMap({ q: '' }));
    expect(tree['state']()).toBe('invalid');
    expect(getTree).toHaveBeenCalledTimes(4);
    getTree.mockReturnValue(of([]));
    params.next(convertToParamMap({ q: 'project = "PRJ"' }));
    expect(getTree).toHaveBeenCalledTimes(5);
    params.next(convertToParamMap({ q: 'project = "prj"' }));
    expect(getTree).toHaveBeenCalledTimes(7);
  });
});
