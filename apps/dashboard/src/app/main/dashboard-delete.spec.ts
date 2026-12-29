import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { RwSidebarService } from '@renwu/app-ui';
import { Dashboard, RwDataService, RwUserService } from '@renwu/core';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { MainComponent } from './main.component';

describe('Dashboard deletion', () => {
  const mine: Dashboard = {
    id: 'a',
    author_id: 'me',
    title: 'One',
    widgets: [],
  };
  const other = { ...mine, id: 'b', author_id: 'other' };
  const navigate = jest.fn();
  let route: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let response: Subject<unknown>;
  let main: MainComponent;
  const remove = jest.fn(() => response);
  beforeEach(() => {
    jest.clearAllMocks();
    route = new BehaviorSubject(convertToParamMap({ id: 'a' }));
    response = new Subject();
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: route } },
        { provide: Router, useValue: { navigate } },
        { provide: RwSidebarService, useValue: {} },
        { provide: TranslocoService, useValue: {} },
        {
          provide: RwUserService,
          useValue: { currentUserValue: { id: 'me' } },
        },
        {
          provide: RwDataService,
          useValue: {
            getDashboard: (id: string) => of(id === 'a' ? mine : other),
            deleteDashboard: remove,
          },
        },
      ],
    });
    main = TestBed.runInInjectionContext(() => new MainComponent());
  });
  it('requires confirmation, ownership and a finished save', () => {
    main.deleteDashboard();
    main.toggle('delete');
    main.dashboardService.saveState.set({ a: 'saving' });
    main.deleteDashboard();
    route.next(convertToParamMap({ id: 'b' }));
    expect(main.panel()).toBeNull();
    main.toggle('delete');
    main.deleteDashboard();
    expect(remove).not.toHaveBeenCalled();
  });
  it('deletes once and selects another owned dashboard after success', () => {
    main.dashboardService.dashboards.set([mine, other, { ...mine, id: 'c' }]);
    main.toggle('delete');
    main.deleteDashboard();
    main.deleteDashboard();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith('a');
    expect(navigate).not.toHaveBeenCalled();
    response.next({ result: 'OK' });
    expect(main.dashboardService.dashboards().map((d) => d.id)).toEqual([
      'b',
      'c',
    ]);
    expect(navigate).toHaveBeenCalledWith(['/dashboard', 'c'], {
      replaceUrl: true,
    });
  });
  it('retains the dashboard when the API completes without a response and allows a retry', () => {
    main.toggle('delete');
    main.deleteDashboard();
    response.complete();
    expect(main.deleteError()).toBe(true);
    expect(main.dashboard()?.id).toBe('a');
    expect(main.dashboardService.dashboards()).toEqual([mine]);
    response = new Subject();
    main.deleteDashboard();
    response.next({ result: 'OK' });
    expect(navigate).toHaveBeenCalledWith(['/search'], { replaceUrl: true });
  });
  it('does not redirect if the user switched dashboards', () => {
    main.toggle('delete');
    main.deleteDashboard();
    route.next(convertToParamMap({ id: 'b' }));
    response.next({ result: 'OK' });
    expect(navigate).not.toHaveBeenCalled();
    expect(main.dashboardService.activeId()).toBe('b');
  });
});
