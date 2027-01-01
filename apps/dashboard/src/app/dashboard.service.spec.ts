import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { Dashboard, RwDataService, RwUserService } from '@renwu/core';
import { Subject, firstValueFrom, of } from 'rxjs';
import { DashboardService } from './dashboard.service';

describe('Dashboard saves', () => {
  const original: Dashboard = {
    id: 'one',
    author_id: 'u',
    title: 'A',
    widgets: [],
  };
  let service: DashboardService;
  let writes: Subject<Dashboard>[];
  beforeEach(() => {
    writes = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RwDataService,
          useValue: {
            saveDashboard: () => {
              const write = new Subject<Dashboard>();
              writes.push(write);
              return write;
            },
          },
        },
        { provide: RwUserService, useValue: { currentUserValue: { id: 'u' } } },
        { provide: TranslocoService, useValue: {} },
      ],
    });
    service = TestBed.inject(DashboardService);
  });
  it('serializes updates and skips stale saves without rolling back a newer draft on navigation', async () => {
    service.persist(original);
    service.persist({ ...original, title: 'B' });
    service.persist({ ...original, title: 'C' });
    expect(writes).toHaveLength(1);
    writes[0].next(original);
    writes[0].complete();
    expect((await firstValueFrom(service.get('one'))).title).toBe('C');
    expect(writes).toHaveLength(2);
    writes[1].next({ ...original, title: 'C' });
    expect(service.saveState()['one']).toBe('saved');
  });
  it('ignores read-only edits and recovers after a failed write', () => {
    service.persist({ ...original, author_id: 'other' });
    expect(writes).toHaveLength(0);
    service.persist(original);
    writes[0].error(new Error('offline'));
    expect(service.saveState()['one']).toBe('error');
    service.persist(original);
    writes[1].next(original);
    expect(service.saveState()['one']).toBe('saved');
  });
});

describe('Dashboard titles', () => {
  let title: Subject<string>;
  const translate = jest.fn(() => title);
  const addDashboard = jest.fn((item: Dashboard) => of({ ...item, id: 'new' }));
  let service: DashboardService;
  beforeEach(() => {
    title = new Subject<string>();
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RwDataService,
          useValue: { getDashboards: () => of([]), addDashboard },
        },
        { provide: RwUserService, useValue: { currentUserValue: { id: 'u' } } },
        { provide: TranslocoService, useValue: { selectTranslate: translate } },
      ],
    });
    service = TestBed.inject(DashboardService);
  });

  it('waits for the scoped dictionary and creates only once on language changes', () => {
    const received = jest.fn();
    service.ensureMine().subscribe(received);
    expect(translate).toHaveBeenCalledWith(
      'my-day',
      {},
      expect.objectContaining({ scope: 'dashboard' }),
    );
    expect(addDashboard).not.toHaveBeenCalled();
    title.next('Мой день');
    title.next('My day');
    expect(received).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Мой день' }),
    );
    expect(addDashboard).toHaveBeenCalledTimes(1);
  });

  it('localizes older default keys without interpreting custom titles', () => {
    expect(service.titleKey('dashboard.my-day')).toBe('dashboard.my-day');
    expect(service.titleKey('dashboard.new-dashboard')).toBe(
      'dashboard.new-dashboard',
    );
    expect(service.titleKey('dashboard.my-day 2')).toBeNull();
    expect(service.titleKey('dashboard.settings')).toBeNull();
    expect(service.titleKey('Мой день')).toBeNull();
    expect(addDashboard).not.toHaveBeenCalled();
  });

  it('does not delay or translate custom titles', async () => {
    const created = await firstValueFrom(service.create({ title: 'Renwu' }));
    expect(created.title).toBe('Renwu');
    expect(translate).not.toHaveBeenCalled();
  });
});
