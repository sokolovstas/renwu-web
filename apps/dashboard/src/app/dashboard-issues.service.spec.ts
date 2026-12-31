import { TestBed } from '@angular/core/testing';
import {
  RwDataService,
  RwSearchService,
  RwWebsocketService,
} from '@renwu/core';
import { Subject, of } from 'rxjs';
import { createQueryWidget } from './dashboard.defaults';
import { DashboardIssuesService } from './dashboard-issues.service';

describe('Dashboard issue sources', () => {
  it('shares matching searches and releases each source with its last widget', () => {
    const search = jest.fn(() => of({ issues: [{ container: { id: 'a' } }] }));
    const changes = new Subject<void>();
    const watchIssues = jest.fn(() => changes);
    TestBed.configureTestingModule({
      providers: [
        DashboardIssuesService,
        { provide: RwSearchService, useValue: { search } },
        {
          provide: RwDataService,
          useValue: { getUserTasks: () => of([{ container: { id: 'b' } }]) },
        },
        {
          provide: RwWebsocketService,
          useValue: { watchIssues },
        },
      ],
    });
    const service = TestBed.inject(DashboardIssuesService);
    const a = service.issues(createQueryWidget()).subscribe();
    const b = service.issues(createQueryWidget({ type: 'table' })).subscribe();
    const c = service
      .issues(createQueryWidget({ source: 'recent' }))
      .subscribe();
    expect(search).toHaveBeenCalledTimes(1);
    a.unsubscribe();
    expect(watchIssues).toHaveBeenCalledTimes(2);
    expect(watchIssues).toHaveBeenCalledWith(['*']);
    b.unsubscribe();
    expect(changes.observed).toBe(true);
    c.unsubscribe();
    expect(changes.observed).toBe(false);
  });
  it('refreshes an empty dashboard source once and recovers from errors', () => {
    jest.useFakeTimers();
    try {
      const changes = new Subject<void>();
      const search = jest
        .fn()
        .mockReturnValueOnce(of({ issues: [] }))
        .mockImplementationOnce(() => {
          throw Error('offline');
        })
        .mockReturnValue(of({ issues: [{ id: 'new' }] }));
      TestBed.configureTestingModule({
        providers: [
          DashboardIssuesService,
          { provide: RwSearchService, useValue: { search } },
          { provide: RwDataService, useValue: {} },
          {
            provide: RwWebsocketService,
            useValue: { watchIssues: () => changes },
          },
        ],
      });
      const source = TestBed.inject(DashboardIssuesService).issues(
        createQueryWidget(),
      );
      const seen = jest.fn();
      const sub = source.subscribe(seen);
      expect(seen).toHaveBeenLastCalledWith([]);
      changes.next();
      changes.next();
      jest.advanceTimersByTime(250);
      expect(seen).toHaveBeenLastCalledWith(null);
      changes.next();
      jest.advanceTimersByTime(250);
      expect(seen).toHaveBeenLastCalledWith([{ id: 'new' }]);
      expect(search).toHaveBeenCalledTimes(3);
      sub.unsubscribe();
    } finally {
      jest.useRealTimers();
    }
  });
});
