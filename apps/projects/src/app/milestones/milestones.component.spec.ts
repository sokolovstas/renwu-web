import { TestBed } from '@angular/core/testing';
import {
  Milestone,
  RwContainerService,
  RwDataService,
  RwWebsocketService,
} from '@renwu/core';
import { EMPTY, NEVER, of, Subject, throwError } from 'rxjs';
import { MilestonesComponent } from './milestones.component';
import { ProjectService } from '../project.service';

describe('MilestonesComponent', () => {
  const row = (id: string, archived = false): Milestone => ({
    id,
    key: id,
    title: id,
    archived,
  });
  let component: MilestonesComponent;
  let list: jest.Mock;
  let sort: jest.Mock;
  let project: ProjectService;

  beforeEach(async () => {
    list = jest.fn();
    sort = jest.fn();
    await TestBed.configureTestingModule({
      imports: [MilestonesComponent],
      providers: [
        RwContainerService,
        {
          provide: RwWebsocketService,
          useValue: { container: NEVER, watchIssues: () => NEVER, resync: NEVER },
        },
      ],
    })
      .overrideComponent(MilestonesComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();
    Object.assign(TestBed.inject(RwContainerService), { getMilestones: list });
    Object.assign(TestBed.inject(RwDataService), { sortMilestones: sort });
    project = TestBed.inject(ProjectService);
    component = TestBed.createComponent(MilestonesComponent).componentInstance;
  });
  it('waits for the project, recovers from failed requests and ignores obsolete results', () => {
    expect(list).not.toHaveBeenCalled();
    const old = new Subject<Milestone[]>();
    list
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(old)
      .mockReturnValueOnce(of([row('new')]));
    project.currentProject.next({ id: 'a', title: 'Demo', key: 'DEMO' });
    expect(component.items()).toBeNull();
    component.reload.next();
    expect(component.items()).toBeUndefined();
    project.currentProject.next({ id: 'b', title: 'Demo', key: 'DEMO' });
    old.next([row('old')]);
    expect(component.items()).toEqual([row('new')]);
  });
  it('keeps hidden rows in place, prevents concurrent sorts and does not mutate the source', () => {
    const items = [row('a'), row('b', true), row('c')];
    list
      .mockReturnValueOnce(of(items))
      .mockReturnValueOnce(of([items[2], items[1], items[0]]));
    const pending = new Subject<{ result: 'OK' }>();
    sort.mockReturnValue(pending);
    project.currentProject.next({ id: 'a', title: 'Demo', key: 'DEMO' });
    component.move(0, 1);
    component.move(1, 0);
    expect(sort).toHaveBeenCalledTimes(1);
    expect(sort).toHaveBeenCalledWith('a', {
      sort: ['c', 'b', 'a'].map((id, i) => ({
        id,
        sort: Number.MAX_SAFE_INTEGER - i,
      })),
    });
    expect(items.map((m) => m.id)).toEqual(['a', 'b', 'c']);
    pending.next({ result: 'OK' });
    pending.complete();
    component.showArchived.set(true);
    expect(component.rows().map((r) => r.item.id)).toEqual(['c', 'b', 'a']);
    expect(component.saving()).toBe(false);
  });
  it.each([
    EMPTY,
    throwError(() => new Error('forbidden')),
    of({ result: 'failed' }),
  ])('restores the order after an unconfirmed write', (response) => {
    const items = [row('a'), row('b')];
    list.mockReturnValue(of(items));
    sort.mockReturnValue(response);
    project.currentProject.next({ id: 'a', title: 'Demo', key: 'DEMO' });
    component.move(1, 0);
    expect(component.items()).toEqual(items);
    expect(component.saving()).toBe(false);
    expect(component.orderFailed()).toBe(true);
  });
  it('handles missing dates and counts, flags only a later calendar day', () => {
    list.mockReturnValue(
      of([
        { ...row('a'), date: '0001-01-01T00:00:00Z', date_calc: '2026-03-03' },
        {
          ...row('b'),
          date: '2026-03-03T08:00:00',
          date_calc: '2026-03-03T16:00:00',
          childs_total: 3,
          childs_resolved: 1,
        },
        {
          ...row('c'),
          date: '2026-03-01',
          date_calc: '2026-03-03',
          childs_total: 2,
          childs_resolved: 3,
        },
      ]),
    );
    project.currentProject.next({ id: 'a', title: 'Demo', key: 'DEMO' });
    expect(component.rows().map((r) => [r.late, r.percent])).toEqual([
      [false, 0],
      [false, 33],
      [true, 100],
    ]);
    expect(component.rows()[0].target).toBeNull();
  });
});
