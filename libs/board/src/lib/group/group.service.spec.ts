import { TestBed } from '@angular/core/testing';
import { RwContainerService, RwDataService } from '@renwu/core';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';
import {
  BoardGroupConfig,
  BoardGroupsConfig,
  BoardSettings,
  BoardStatusColumnConfig,
} from '../board.model';
import { RwGroupService } from './group.service';

describe('RwGroupService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        RwGroupService,
        {
          provide: RwContainerService,
          useValue: {
            containersIDMap: new BehaviorSubject(
              new Map([
                ['c1', { team: [{ user: { id: 'a', full_name: 'Ada' } }, {}] }],
                [
                  'c2',
                  {
                    team: [
                      { user: { id: 'a', full_name: 'Ada' } },
                      { user: { id: 'b', username: 'Ben' } },
                    ],
                  },
                ],
                ['c3', { team: [{ user: { id: 'outside' } }] }],
              ]),
            ),
            statusMap: new Map([
              ['open', { id: 'open', label: 'Open', sort: 1 }],
              ['reopened', { id: 'reopened', label: 'Reopened', sort: 2 }],
              ['done', { id: 'done', label: 'Done', sort: 3 }],
            ]),
            priorityMap: new Map(),
            typeMap: new Map(),
            resolutionMap: new Map(),
            getMilestones: jest.fn().mockReturnValue(of([])),
          },
        },
        {
          provide: RwDataService,
          useValue: {
            getDictionaryOptions: jest.fn().mockReturnValue(of([])),
          },
        },
      ],
    });
  });

  it('excludes parents from groups and counts without changing source issues', async () => {
    const config = new BoardGroupsConfig();
    config.groups = [];
    config.hideParents = true;
    const issues = [
      { id: 'parent', have_childs: true },
      { id: 'leaf', have_childs: false },
      { id: 'standalone' },
    ];
    const service = TestBed.inject(RwGroupService);
    const root = await firstValueFrom(service.group(issues, config));
    expect(root.items.map((issue) => issue.id)).toEqual(['leaf', 'standalone']);
    expect(issues).toHaveLength(3);
  });

  it('should be created', () => {
    expect(TestBed.inject(RwGroupService)).toBeTruthy();
  });

  it('builds assignee rows and empty status columns across matching projects', async () => {
    const service = TestBed.inject(RwGroupService);
    const status = TestBed.inject(RwContainerService).statusMap.get('open');
    const issues = [
      {
        id: 'i1',
        container: { id: 'c1' },
        status,
        assignes_calc: [{ id: 'a' }],
      },
      { id: 'i2', container: { id: 'c2' }, status, assignes_calc: [] },
      { id: 'i3', status, assignes: [{ id: 'other', username: 'Vic' }] },
      { id: 'i4', status },
    ];
    await firstValueFrom(service.loadDictionaries('c1', issues));
    const config = new BoardGroupsConfig('Board');
    const rows = new BoardGroupConfig();
    rows.field = BoardSettings.groupFields.find((f) => f.id === 'assignee');
    rows.view = BoardSettings.groupViews.find((v) => v.id === 'rows');
    config.groups = [rows, new BoardGroupConfig()];
    const root = await firstValueFrom(service.group(issues, config));
    expect(root.groups.map((g) => g.label)).toEqual([
      'Ada',
      'Ben',
      'Unassigned',
      'Vic',
    ]);
    for (const row of root.groups) {
      expect(row.groups.map((g) => g.id)).toEqual(['open', 'reopened', 'done']);
    }
    expect(root.groups.map((g) => g.groups[0].items.length)).toEqual([
      1, 0, 2, 1,
    ]);
    rows.showEmpty = false;
    const filtered = await firstValueFrom(service.group(issues, config));
    expect(filtered.groups.map((g) => g.id)).toEqual([
      'a',
      '__unassigned',
      'other',
    ]);
  });

  it('retains actual groups if the board has no cached team', async () => {
    const service = TestBed.inject(RwGroupService);
    await firstValueFrom(service.loadDictionaries('unknown'));
    const config = new BoardGroupsConfig();
    config.groups[0].field = BoardSettings.groupFields.find(
      (f) => f.id === 'reporter',
    );
    const root = await firstValueFrom(
      service.group(
        [{ id: 'i1', reporter: { id: 'r', username: 'R' } }],
        config,
      ),
    );
    expect(root.groups.map((g) => g.label)).toEqual(['R']);
  });

  it('groups several statuses into one custom status column', async () => {
    const service = TestBed.inject(RwGroupService);
    await firstValueFrom(service.loadDictionaries('c1'));
    const statuses = TestBed.inject(RwContainerService).statusMap;
    const config = new BoardGroupsConfig('B');
    const group = new BoardGroupConfig();
    group.field = BoardSettings.groupFields.find(
      (field) => field.id === 'status-buckets',
    );
    group.view = BoardSettings.groupViews[0];
    group.showEmpty = true;
    const active = new BoardStatusColumnConfig('Active');
    active.id = 'active';
    active.query = 'status = open,reopened';
    active.targetStatus = 'open';
    const done = new BoardStatusColumnConfig('Done');
    done.id = 'done';
    done.query = 'status = done';
    done.targetStatus = 'done';
    group.statusColumns = [active, done];
    config.groups = [group];

    const root = await firstValueFrom(
      service.group(
        [
          { id: '1', status: statuses.get('open'), estimated_time: 14400 },
          {
            id: '2',
            status: statuses.get('reopened'),
            estimated_time: 28800,
            completion: 50,
          },
          { id: '3', status: statuses.get('done') },
        ],
        config,
        {
          columns: [
            { id: 'active', issue_ids: ['1', '2'], count: 2 },
            { id: 'done', issue_ids: ['3'], count: 1 },
          ],
          issues: [],
        },
      ),
    );

    expect(root.groups.map((g) => `${g.label}:${g.items.length}`)).toEqual([
      'Active:2',
      'Done:1',
    ]);
    expect(root.groups[0].reduce).toEqual({
      count: 2,
      timePlanned: 43200,
      timeRemaining: 28800,
      timeLogged: 0,
    });
  });

  it('can group custom status columns by query', async () => {
    const service = TestBed.inject(RwGroupService);
    await firstValueFrom(service.loadDictionaries('c1'));
    const statuses = TestBed.inject(RwContainerService).statusMap;
    const config = new BoardGroupsConfig('B');
    const group = new BoardGroupConfig();
    group.field = BoardSettings.groupFields.find(
      (field) => field.id === 'status-buckets',
    );
    group.view = BoardSettings.groupViews[0];
    group.showEmpty = false;
    const high = {
      id: 'high',
      label: 'High',
      sort: 1,
      symbol: '↑',
      color: '#c11',
      default: false,
    };
    const low = {
      id: 'low',
      label: 'Low',
      sort: 2,
      symbol: '↓',
      color: '#333',
      default: true,
    };
    const urgent = new BoardStatusColumnConfig('Urgent open');
    urgent.id = 'urgent';
    urgent.query = 'status = open,reopened and priority = High';
    urgent.targetStatus = 'open';
    const other = new BoardStatusColumnConfig('Other open');
    other.id = 'other-open';
    other.query = 'status = open,reopened';
    other.targetStatus = 'open';
    group.statusColumns = [urgent, other];
    config.groups = [group];

    const root = await firstValueFrom(
      service.group(
        [
          {
            id: '1',
            status: statuses.get('open'),
            priority: high,
          },
          {
            id: '2',
            status: statuses.get('reopened'),
            priority: low,
          },
          {
            id: '3',
            status: statuses.get('done'),
            priority: high,
          },
        ],
        config,
        {
          columns: [
            { id: 'urgent', issue_ids: ['1'], count: 1 },
            { id: 'other-open', issue_ids: ['2'], count: 1 },
            { id: '__other', issue_ids: ['3'], count: 1 },
          ],
          issues: [],
        },
      ),
    );

    expect(root.groups.map((g) => `${g.label}:${g.items.length}`)).toEqual([
      'Urgent open:1',
      'Other open:1',
      'Other:1',
    ]);
  });
});
