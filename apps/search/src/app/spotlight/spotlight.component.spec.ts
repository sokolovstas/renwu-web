import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RenwuSearchOverlayService, RwSidebarService } from '@renwu/app-ui';
import { RwDataService, RwUserService } from '@renwu/core';
import { BehaviorSubject, EMPTY, of, Subject } from 'rxjs';
import { SearchSpotlightComponent } from './spotlight.component';

describe('spotlight search', () => {
  const task = { id: '1', key: 'APP-1', title: 'First' };
  const event = (key: string) =>
    new KeyboardEvent('keydown', { key, cancelable: true });
  function setup() {
    const sidebar = { setCurrentTask: jest.fn() };
    const data = {
      getUserTasks: jest.fn().mockReturnValue(of([task])),
      getContainers: jest.fn().mockReturnValue(of([])),
      quickSearch: jest.fn().mockReturnValue(of({ issues: [task], hits: [] })),
    };
    TestBed.configureTestingModule({
      imports: [SearchSpotlightComponent],
      providers: [
        provideRouter([]),
        RenwuSearchOverlayService,
        { provide: RwSidebarService, useValue: sidebar },
        { provide: RwDataService, useValue: data },
        {
          provide: RwUserService,
          useValue: { userList: new BehaviorSubject([]) },
        },
      ],
    });
    const component = TestBed.createComponent(
      SearchSpotlightComponent,
    ).componentInstance;
    const result = jest.fn();
    const sub = component.view$.subscribe(result);
    const latest = () => result.mock.calls.at(-1)[0];
    return { sidebar, data, component, sub, latest };
  }
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('lists recent tasks in server order and does not search until typing', () => {
    const { data, latest, component, sidebar, sub } = setup();
    expect(data.getUserTasks).toHaveBeenCalledWith('recent');
    expect(data.quickSearch).not.toHaveBeenCalled();
    expect(latest().items[0].subtitle).toBe('APP-1');
    component.onPanelKeydown(event('Enter'));
    expect(sidebar.setCurrentTask).toHaveBeenCalledWith(task);
    sub.unsubscribe();
  });

  it('drops stale actions immediately and cancels a previous request before debounce', () => {
    const { data, latest, component, sidebar, sub } = setup();
    const slow = new Subject();
    data.quickSearch.mockReturnValueOnce(slow);
    const stale = latest().items[0];
    component.onQuery('first');
    component.onPanelKeydown(event('Enter'));
    component.openItem(stale);
    expect(sidebar.setCurrentTask).not.toHaveBeenCalled();
    jest.advanceTimersByTime(200);
    expect(slow.observed).toBe(true);
    component.onQuery('next');
    expect(slow.observed).toBe(false);
    component.onPanelKeydown(event('ArrowDown'));
    component.onPanelKeydown(event('Enter'));
    expect(sidebar.setCurrentTask).not.toHaveBeenCalled();
    expect(latest().state).toBe('loading');
    jest.advanceTimersByTime(200);
    component.onPanelKeydown(event('Enter'));
    expect(sidebar.setCurrentTask).toHaveBeenCalledTimes(1);
    sub.unsubscribe();
  });

  it('keeps project matches when issue search completes empty and supports retry', () => {
    const { data, component, latest, sub } = setup();
    data.getContainers.mockReturnValue(
      of([{ key: 'TEST', title: 'Test app' }]),
    );
    data.quickSearch.mockReturnValueOnce(EMPTY);
    component.onQuery('test');
    jest.advanceTimersByTime(200);
    expect(latest().state).toBe('unavailable');
    expect(latest().items[0].kind).toBe('project');
    component.retry();
    jest.advanceTimersByTime(200);
    expect(latest().state).toBe('ready');
    expect(latest().items[0].kind).toBe('issue');
    sub.unsubscribe();
  });
});
