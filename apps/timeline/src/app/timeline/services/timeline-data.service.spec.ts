import { TestBed } from '@angular/core/testing';
import { EMPTY, firstValueFrom, of } from 'rxjs';
import { Container, Issue, RwDataService, TimelineService } from '@renwu/core';
import { resolveTimelineContainers } from '../timeline-container';
import { TimelineDataService } from './timeline-data.service';

describe('filtered project timelines', () => {
  const projects = [
    { id: 'vk', key: 'VKVIDEO' },
    { id: 'vo', key: 'VO' },
  ] as Container[];
  const filters = {
    q: 'label = Q1-2027',
    hierarchy: 'subtasks',
    sort: 'date_start_calc',
  };
  const tree = jest.fn();
  const milestones = jest.fn();
  let service: TimelineDataService;

  beforeEach(() => {
    tree.mockReset();
    milestones.mockReset().mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        TimelineDataService,
        { provide: TimelineService, useValue: {} },
        {
          provide: RwDataService,
          useValue: {
            getContainerIssueTreeGrouped: tree,
            getMilestones: milestones,
          },
        },
      ],
    });
    service = TestBed.inject(TimelineDataService);
  });

  it('includes 18 VK Video and 6 Viqeo tasks with their original hierarchy', async () => {
    function group(id: string, first: number, count: number) {
      const childs = Array.from({ length: count - 1 }, (_, i) => ({
        id: id + (first + i + 1),
      }));
      return {
        key: { id, username: id },
        issues: [{ id: id + first, childs }],
      };
    }
    tree
      .mockReturnValueOnce(
        of([
          group('a', 208, 5),
          group('n', 213, 5),
          group('e', 218, 4),
          group('s', 222, 4),
        ]),
      )
      .mockReturnValueOnce(of([group('d', 10, 6)]));
    const scope = resolveTimelineContainers(projects, 'VKVIDEO', filters.q);
    const { groups, failed } = await firstValueFrom(
      service.loadProjects(scope, 'assignee', filters),
    );
    expect(tree.mock.calls).toEqual([
      ['vk', 'assignee', filters],
      ['vo', 'assignee', filters],
    ]);
    expect(failed).toEqual([]);
    expect(groups).toHaveLength(5);
    const roots = groups.flatMap((g) => g.issues);
    expect(roots.flatMap((r) => [r, ...r.childs])).toHaveLength(24);
    expect(roots.find((i) => i.id === 'd10').childs).toHaveLength(5);
  });

  it('merges a shared assignee and sorts their tasks across projects', async () => {
    const group = (issue: Issue) => of([{ key: { id: 'd' }, issues: [issue] }]);
    tree
      .mockReturnValueOnce(group({ id: 'v1', date_start_calc: '2027-03-01' }))
      .mockReturnValueOnce(group({ id: 'v2', date_start_calc: '2027-02-01' }));
    const { groups } = await firstValueFrom(
      service.loadProjects(projects, 'assignee', {
        ...filters,
        hierarchy: 'leaves',
      }),
    );
    expect(groups).toHaveLength(1);
    expect(groups[0].issues.map((i) => i.id)).toEqual(['v2', 'v1']);
  });

  it('keeps successful projects when another request completes empty', async () => {
    tree
      .mockReturnValueOnce(EMPTY)
      .mockReturnValueOnce(of([{ key: null, issues: [{ id: 'vo' }] }]));
    milestones.mockReturnValue(EMPTY);
    const { groups, failed } = await firstValueFrom(
      service.loadProjects(projects, 'none', filters),
    );
    expect(groups[0].issues).toEqual([{ id: 'vo' }]);
    expect(failed).toEqual(['VKVIDEO']);
  });
});
