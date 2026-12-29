import { TestBed } from '@angular/core/testing';
import {
  RwDataService,
  RwSearchService,
  RwWebsocketService,
} from '@renwu/core';
import { NEVER, of } from 'rxjs';
import { createQueryWidget } from './dashboard.defaults';
import { DashboardIssuesService } from './dashboard-issues.service';

describe('Dashboard issue sources', () => {
  it('shares matching searches and keeps projects from all active widgets subscribed', () => {
    const search = jest.fn(() => of({ issues: [{ container: { id: 'a' } }] }));
    const ids = new Set<string>();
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
          useValue: {
            onIssueEvent: () => NEVER,
            clearId: () => ids.clear(),
            pushId: (_: string, id: string) => ids.add(id),
            sendView: jest.fn(),
          },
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
    expect([...ids]).toEqual(['a', 'b']);
    b.unsubscribe();
    expect([...ids]).toEqual(['b']);
    c.unsubscribe();
    expect(ids.size).toBe(0);
  });
});
