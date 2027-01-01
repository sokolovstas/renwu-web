import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RwSidebarService } from '@renwu/app-ui';
import {
  QueryBuilderComponent,
  RwDataService,
  RwIssueDateTimeService,
  RwIssueService,
  RwSearchService,
  RwShortcutService,
  RwUserService,
  RwWebsocketService,
  TimelineService,
  TimelineTicksId,
} from '@renwu/core';
import { NEVER, Subject, of } from 'rxjs';
import { TimelineScaleComponent } from './scale/timeline-scale.component';
import { TimelineDataService } from './services/timeline-data.service';
import { TimelineSettingsService } from './services/timeline-settings.service';
import { TimelineStateService } from './services/timeline-state.service';
import { TimelineComponent } from './timeline.component';

describe('timeline panels', () => {
  const original = window.matchMedia;
  let fixture: ComponentFixture<TimelineComponent>;
  let screen: EventTarget & { matches: boolean };
  let root: HTMLElement;
  let changes: Subject<void>;
  const sidebar = {
    scrollToMain: jest.fn(),
    scrollToSidebar: jest.fn(),
    setCurrentTask: jest.fn(),
  };
  const settings = {
    initSettings: jest.fn(),
    grouping: () => 'assignee',
    hierarchyMode: () => 'subtasks',
    sortParam: () => 'status',
    timelineSettings: signal({
      scale: 5000,
      scaleTick: TimelineTicksId.DAY,
      showTable: true,
      tableWidth: 350,
      issueRowHeightPx: 22,
      fontSize: 10,
      milestoneRowHeightPx: 24,
      showWorkforce: false,
      open_index_group: {},
      open_index: {},
    }),
    setIssueRowHeightPx: jest.fn((value: number, mobile: boolean) => {
      if (mobile) {
        settings.timelineSettings.update((s) => ({ ...s, mobileIssueRowHeightPx: value }));
      }
    }),
    setOpenGroupIndex: jest.fn(),
    setShowTable: jest.fn(),
  };
  const scheduled = {
    id: 'one',
    key: 'Q-1',
    title: 'First task',
    date_start_calc: '2027-01-23T10:00:00Z',
    date_end_calc: '2027-01-24T10:00:00Z',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    settings.timelineSettings.update((s) => ({ ...s, mobileIssueRowHeightPx: undefined }));
    changes = new Subject<void>();
    screen = Object.assign(new EventTarget(), { matches: true });
    window.matchMedia = jest.fn().mockReturnValue(screen);
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const data = {
      loadContainers: () => of([{ id: 'project', key: 'Q' }]),
      loadProjects: () =>
        of({
          groups: [
            {
              id: 'g',
              key: { full_name: 'Artem' },
              issues: [
                scheduled,
                { id: 'two', key: 'Q-2', title: 'Unscheduled' },
              ],
            },
          ],
          milestones: [],
          failed: [],
        }),
      parseLinksFromIssues: (): [] => [],
    };

    TestBed.configureTestingModule({
      imports: [TimelineComponent],
      providers: [
        provideRouter([]),
        { provide: RwSidebarService, useValue: sidebar },
        {
          provide: RwUserService,
          useValue: { currentUser: of(null), getTimeZone: () => 'UTC' },
        },
        { provide: RwDataService, useValue: {} },
        { provide: RwIssueService, useValue: {} },
        {
          provide: RwWebsocketService,
          useValue: { watchIssues: jest.fn(() => changes) },
        },
        { provide: RwShortcutService, useValue: { subscribe: jest.fn() } },
        {
          provide: RwIssueDateTimeService,
          useValue: {
            issueDateTime: { hours24InDay: true, show24HoursInDay: of(true) },
          },
        },
        {
          provide: TimelineService,
          useValue: {
            calcMinMaxDate: () => ({
              dateStart: new Date('2027-01-01'),
              dateEnd: new Date('2027-02-01'),
            }),
          },
        },
      ],
    })
      .overrideComponent(TimelineComponent, {
        remove: { imports: [QueryBuilderComponent, TimelineScaleComponent] },
      })
      .overrideComponent(TimelineComponent, {
        set: {
          schemas: [NO_ERRORS_SCHEMA],
          providers: [
            { provide: RwSearchService, useValue: { listOptions: NEVER } },
            { provide: TimelineDataService, useValue: data },
            { provide: TimelineSettingsService, useValue: settings },
            {
              provide: TimelineStateService,
              useValue: {
                recalculateIndexes: jest.fn(),
                setSelected: jest.fn(),
              },
            },
          ],
        },
      });
    fixture = TestBed.createComponent(TimelineComponent);
    root = fixture.nativeElement;
    fixture.detectChanges();
    fixture.detectChanges();
    const viewport = root.querySelector('.timeline-viewport');
    Object.defineProperties(viewport, {
      clientWidth: { value: 390 },
      clientHeight: { value: 129 },
    });
  });

  afterEach(() => {
    fixture?.destroy();
    window.matchMedia = original;
    jest.restoreAllMocks();
  });

  function click(selector: string) {
    const target = root.querySelector<HTMLElement>(selector);
    if (!target) throw new Error('Missing ' + selector);
    target.click();
    fixture.detectChanges();
  }

  it('subscribes to the resolved project and refreshes the existing timeline once per burst', () => {
    jest.useFakeTimers();
    try {
      const watch = TestBed.inject(RwWebsocketService).watchIssues;
      expect(watch).toHaveBeenLastCalledWith(['project']);
      const api = fixture.debugElement.injector.get(TimelineDataService);
      const load = jest.spyOn(api, 'loadProjects');
      changes.next();
      changes.next();
      jest.advanceTimersByTime(350);
      fixture.detectChanges();
      expect(load).toHaveBeenCalledTimes(1);
      fixture.destroy();
      expect(changes.observed).toBe(false);
    } finally { jest.useRealTimers(); }
  });

  it('keeps a single shared filter in the task panel on phones and above the chart on desktop', () => {
    const query = 'renwu-query-builder';
    expect(root.querySelectorAll(query)).toHaveLength(1);
    expect(root.querySelector('.app-second-sidebar ' + query)).toBeTruthy();
    expect(root.querySelector('.timeline-task-list ' + query)).toBeNull();
    expect(root.querySelector('.timeline-toolbar ' + query)).toBeNull();
    screen.matches = false;
    screen.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelectorAll(query)).toHaveLength(1);
    expect(root.querySelector('.timeline-toolbar ' + query)).toBeTruthy();
  });

  it('moves the only scale and settings panel to the left on mobile and back on resize', () => {
    const scale = 'renwu-timeline-scale';
    expect(root.querySelectorAll(scale)).toHaveLength(1);
    expect(root.querySelector('#timeline-tasks ' + scale)).toBeTruthy();
    expect(root.querySelector('.app-main-content ' + scale)).toBeNull();
    expect(root.querySelector('.timeline-table-toggle')).toBeNull();
    const button = root.querySelector('.timeline-menu rw-button');
    expect(button.getAttribute('aria-controls')).toBe('timeline-tasks');

    sidebar.scrollToMain.mockClear();
    root.querySelector(scale).dispatchEvent(new Event('nowClicked'));
    expect(sidebar.scrollToMain).toHaveBeenCalledTimes(1);

    screen.matches = false;
    screen.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelectorAll(scale)).toHaveLength(1);
    expect(root.querySelector('.timeline-toolbar ' + scale)).toBeTruthy();
    expect(root.querySelector('.timeline-menu')).toBeNull();
    expect(root.querySelector('.timeline-table-toggle')).toBeTruthy();
    root.querySelector(scale).dispatchEvent(new Event('nowClicked'));
    expect(sidebar.scrollToMain).toHaveBeenCalledTimes(1);
  });

  it('projects a single expandable task tree into the left panel and preserves desktop settings', () => {
    expect(
      root.querySelectorAll('.app-second-sidebar .issue-row'),
    ).toHaveLength(2);
    expect(
      root.querySelector('.app-main-content .timeline-overlay-table'),
    ).toBeNull();
    expect(
      root.querySelector('.app-main-content .timeline-world'),
    ).toBeTruthy();
    click('.timeline-menu rw-button');
    expect(sidebar.scrollToSidebar).toHaveBeenCalled();
    click('.group-row');
    expect(root.querySelector('.issue-row')).toBeNull();
    expect(root.querySelector('.timeline-item')).toBeNull();
    click('.group-row');
    expect(root.querySelectorAll('.timeline-item')).toHaveLength(1);
    screen.matches = false;
    screen.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelector('.app-second-sidebar .issue-row')).toBeNull();
    expect(
      root.querySelectorAll('.timeline-overlay-table .issue-row'),
    ).toHaveLength(2);
    expect(root.querySelector<HTMLElement>('.issue-row').style.height).toBe(
      '22px',
    );
    expect(settings.setShowTable).not.toHaveBeenCalled();
  });

  it('uses one mobile height for groups, tasks and bars, without resizing desktop rows', () => {
    const row = (selector: string) => root.querySelector<HTMLElement>(selector);
    const resize = (value: number) => {
      fixture.debugElement
        .query(By.css('renwu-timeline-scale'))
        .triggerEventHandler('rowHeightChanged', value);
      fixture.detectChanges();
    };
    expect(row('.issue-row').style.height).toBe('44px');
    resize(24);
    expect(settings.setIssueRowHeightPx).toHaveBeenCalledWith(24, true);
    for (const selector of ['.group-row', '.issue-row', '.timeline-item', '.timeline-item-empty']) {
      expect(row(selector).style.height).toBe('24px');
    }
    expect(row('.issue-row').classList.contains('single-line')).toBe(true);
    resize(44);
    expect(row('.issue-row').classList.contains('single-line')).toBe(false);
    resize(30);
    screen.matches = false;
    screen.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(row('.issue-row').style.height).toBe('22px');
  });

  it('preserves the top task and horizontal offset when the height changes', () => {
    const list = root.querySelector<HTMLElement>('.timeline-task-list');
    Object.defineProperties(list, {
      clientHeight: { value: 88 },
      scrollHeight: { value: 132 },
    });
    list.scrollTop = 22;
    list.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    const world = root.querySelector<HTMLElement>('.timeline-world');
    const x = world.style.getPropertyValue('--timeline-pan-x');
    expect(world.style.transform).toContain('-22px');
    fixture.debugElement
      .query(By.css('renwu-timeline-scale'))
      .triggerEventHandler('rowHeightChanged', 56);
    fixture.detectChanges();
    expect(world.style.transform).toContain('-28px');
    expect(world.style.getPropertyValue('--timeline-pan-x')).toBe(x);
    expect(list.scrollTop).toBe(28);
  });

  it('locates a scheduled task on the chart, then opens its details from the bar', () => {
    sidebar.scrollToMain.mockClear();
    click('.issue-row');
    expect(sidebar.scrollToMain).toHaveBeenCalled();
    expect(sidebar.setCurrentTask).not.toHaveBeenCalled();
    expect(
      root.querySelector('.timeline-item.timeline-row-highlight'),
    ).toBeTruthy();
    expect(
      root.querySelector<HTMLElement>('.timeline-world').style.transform,
    ).toContain('-192px');
    click('.timeline-item .bar');
    expect(sidebar.setCurrentTask).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'Q-1' }),
      { scroll: true },
    );
  });

  it('mirrors native list scrolling and only hides the toolbar for graph gestures', () => {
    const menu = root.querySelector<HTMLElement>('.timeline-toolbar');
    const viewport = root.querySelector<HTMLElement>('.timeline-viewport');
    const list = root.querySelector<HTMLElement>('.timeline-task-list');
    const world = root.querySelector<HTMLElement>('.timeline-world');
    Object.defineProperty(menu, 'offsetHeight', { value: 91 });
    Object.defineProperties(list, {
      scrollHeight: { value: 132 },
      clientHeight: { value: 100 },
    });
    list.scrollTop = 26;
    list.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(world.style.transform).toContain('-26px');
    expect(root.querySelector('.timeline-toolbar-show')).toBeNull();
    viewport.dispatchEvent(new WheelEvent('wheel', { deltaY: 70 }));
    fixture.detectChanges();
    expect(world.style.transform).toContain('-44px');
    expect(menu.style.getPropertyValue('--toolbar-offset')).toBe('-91px');
    expect(list.scrollTop).toBe(32);
    list.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(world.style.transform).toContain('-44px');
    click('.timeline-toolbar-show');
    expect(menu.style.getPropertyValue('--toolbar-offset')).toBe('0px');
    viewport.dispatchEvent(new WheelEvent('wheel', { deltaX: 46 }));
    fixture.detectChanges();
    expect(root.querySelector('.timeline-toolbar-show')).toBeTruthy();
    viewport.dispatchEvent(new WheelEvent('wheel', { deltaY: -50 }));
    fixture.detectChanges();
    expect(list.scrollTop).toBe(0);
    expect(root.querySelector('.timeline-toolbar-show')).toBeNull();
  });

  it('opens tasks without bars directly', () => {
    root.querySelectorAll<HTMLElement>('.issue-row')[1].click();
    expect(sidebar.setCurrentTask).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'Q-2' }),
      { scroll: true },
    );
  });
});
