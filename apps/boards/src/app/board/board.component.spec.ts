import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RwSidebarService } from '@renwu/app-ui';
import {
  BoardGroup,
  BoardGroupConfig,
  BoardGroupsConfig,
  BoardSettings,
  BoardStatusColumnConfig,
  RwBoardService,
  RwGroupService,
} from '@renwu/board';
import {
  ListOptions,
  RwDataService,
  RwContainerService,
  RwQueryBuilderService,
  RwSearchService,
  RwUserService,
  RwWebsocketService,
  Status,
} from '@renwu/core';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { BoardComponent } from './board.component';

describe('BoardComponent', () => {
  let fixture: ComponentFixture<BoardComponent>;

  beforeEach(async () => {
    const mockGroup = new BoardGroup(new BoardGroupConfig());
    const mockBoard = BoardGroupsConfig.fromServer({
      id: '1',
      title: 'T',
      groups: [
        {
          field: 'status',
          view: 'columns',
          fixed: [],
          group_only: false,
          show_empty: true,
        },
      ],
      view: 'cards-v',
      type: 'card',
      shared: false,
      author_id: 'u1',
      show_logs: false,
      hide_parents: false,
      collapse_empty: false,
    });
    const containers$ = new BehaviorSubject([{ id: 'c1', key: 'p', title: 'P' }]);
    const listOptions$ = new BehaviorSubject(new ListOptions('closed="false"'));
    const issueEvents = new Subject<{
      type: string;
      container: string;
      issues: string[];
    }>();

    await TestBed.configureTestingModule({
      imports: [BoardComponent],
      providers: [
        provideRouter([]),
        {
          provide: RwBoardService,
          useValue: {
            getBoard: jest.fn().mockReturnValue(of(mockBoard)),
          },
        },
        {
          provide: RwSearchService,
          useValue: {
            listOptions: listOptions$,
            setListOptions: jest.fn((options: ListOptions) =>
              listOptions$.next(options),
            ),
            updateQuery: jest.fn((query: string) => {
              const options = new ListOptions(query);
              options.hash = 'h1';
              listOptions$.next(options);
            }),
            search: jest
              .fn()
              .mockReturnValue(of({ issues: [{ id: 'i1', container: { id: 'c1' } }] })),
          },
        },
        {
          provide: RwQueryBuilderService,
          useValue: {},
        },
        {
          provide: RwDataService,
          useValue: { saveIssue: jest.fn().mockReturnValue(of({})) },
        },
        {
          provide: RwContainerService,
          useValue: { containers: containers$ },
        },
        {
          provide: RwWebsocketService,
          useValue: { watchIssues: jest.fn(() => issueEvents) },
        },
        {
          provide: RwUserService,
          useValue: { getUsername: jest.fn().mockReturnValue('me') },
        },
        {
          provide: RwGroupService,
          useValue: {
            loadDictionaries: jest.fn().mockReturnValue(of([])),
            group: jest.fn().mockReturnValue(of(mockGroup)),
          },
        },
        {
          provide: RwSidebarService,
          useValue: {
            currentTask: new BehaviorSubject(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BoardComponent);
  });

  it('refreshes mixed projects once per burst and retains still-visible selections', () => {
    jest.useFakeTimers();
    try {
      const board = fixture.componentInstance;
      const changes = new Subject<void>();
      const watch = TestBed.inject(RwWebsocketService).watchIssues as jest.Mock;
      watch.mockReturnValue(changes);
      const search = TestBed.inject(RwSearchService).search as jest.Mock;
      const sub = board.boardData$.subscribe();
      expect(watch).toHaveBeenCalledWith(['*']);
      const count = search.mock.calls.length;
      board.selectedIssues.set([{ id: 'i1' }, { id: 'gone' }]);
      search.mockReturnValue(of({ issues: [{ id: 'i1', title: 'edited', container: { id: 'c1' } }, { id: 'new', container: { id: 'c2' } }] }));
      changes.next();
      changes.next();
      jest.advanceTimersByTime(250);
      expect(search).toHaveBeenCalledTimes(count + 1);
      expect(board.selectedIssues()).toEqual([expect.objectContaining({ id: 'i1', title: 'edited', __is_selected: true })]);
      sub.unsubscribe();
      expect(changes.observed).toBe(false);
    } finally { jest.useRealTimers(); }
  });

  it('loads column queries by level and reuses results for header changes', () => {
    const board = fixture.componentInstance;
    const config = new BoardGroupsConfig();
    config.id = '1';
    for (const id of ['review', 'ready']) {
      const group = new BoardGroupConfig();
      group.field = BoardSettings.groupFields.find(
        (f) => f.id === 'status-buckets',
      );
      const column = new BoardStatusColumnConfig(id);
      column.id = id;
      column.query = 'status = ' + id;
      group.statusColumns = [column];
      config.groups.push(group);
    }
    const getBoardBuckets = jest.fn(({ columns }) =>
      of({ issues: [], columns }),
    );
    TestBed.inject(RwDataService).getBoardBuckets = getBoardBuckets;
    board.onSettingsUpdateGrouping(config);
    const sub = board.rootGroup$.subscribe();
    config.groups[1].headerRenderer = 'estimate';
    board.onSettingsUpdateGrouping(config);
    expect(getBoardBuckets).toHaveBeenCalledTimes(2);
    const group = TestBed.inject(RwGroupService).group as jest.Mock;
    const [, displayed, buckets] = group.mock.calls.at(-1);
    expect(displayed.groups[1].headerRenderer).toBe('estimate');
    expect(buckets.get(1).columns[0].id).toBe('review');
    expect(buckets.get(2).columns[0].id).toBe('ready');
    sub.unsubscribe();
  });

  it('selects a whole partially selected lane and writes both axes on drop', () => {
    const board = fixture.componentInstance;
    const group = new BoardGroup(new BoardGroupConfig());
    group.items = [{ id: '1' }, { id: '2' }];
    group.issue = { assignes_calc: [], status: { id: 'done' } as Status };
    const issue = group.items[0];
    board.onSelected({ group, issue });
    board.onSelected({ group, issue, all: true });
    expect(board.selectedIssues()).toHaveLength(2);
    board.onIssueDropped({ issueId: '1', targetGroup: group });
    const save = TestBed.inject(RwDataService).saveIssue;
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenCalledWith('2', {
      assignes: [],
      status: { id: 'done' },
    });
    expect(board.selectedIssues()).toHaveLength(0);
  });

  it('opens a draft with both axes, preserving the board query', () => {
    const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const row = new BoardGroup(new BoardGroupConfig());
    row.issue = { assignes_calc: [] };
    row.items = [{ container: { id: 'project' } }];
    const cell = new BoardGroup(new BoardGroupConfig());
    cell.parent = row;
    cell.issue = { status: { id: 'review' } as Status };
    fixture.componentInstance.onAddTask(cell);
    expect(navigate).toHaveBeenCalledWith([{ outlets: { section: ['task', 'new'] } }], {
      queryParamsHandling: 'preserve',
      state: { draftIssue: {
        id: 'new', container: { id: 'project' }, assignes: [], status: { id: 'review' },
      } },
    });
  });

  it('allows overriding a saved leaf filter in both directions', () => {
    const board = fixture.componentInstance;
    board.onLeafOnlyChanged(false, true);
    expect(board.viewOverride$.value.hideParents).toBe(false);
    board.onLeafOnlyChanged(true, true);
    expect(board.viewOverride$.value.hideParents).toBeUndefined();
    board.onLeafOnlyChanged(true, false);
    expect(board.viewOverride$.value.hideParents).toBe(true);
    board.resetDisplayOverride();
    expect(board.viewOverride$.value.hideParents).toBeUndefined();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });
});
