import { TestBed } from '@angular/core/testing';
import { Milestone, RwDataService } from '@renwu/core';
import { of, firstValueFrom, throwError } from 'rxjs';
import { createQueryWidget, widgetsFromSettings } from '../dashboard.defaults';
import {
  DashboardMilestonesService,
  milestoneRow,
} from './dashboard-milestones.service';

describe('Tracked milestones', () => {
  const base: Milestone = {
    id: 'm1',
    title: 'Release',
    key: 'R',
    date: '2027-01-10T12:00:00Z',
    date_calc: '2027-01-13T12:00:00Z',
    childs_total: 4,
    childs_resolved: 3,
  };
  it('uses task counts and distinguishes forecast slippage from a missed target', () => {
    expect(milestoneRow(base, new Date(2027, 0, 9))).toMatchObject({
      late: false,
      slip: true,
      percent: 75,
    });
    expect(milestoneRow(base, new Date(2027, 0, 11)).late).toBe(true);
    expect(
      milestoneRow({ ...base, childs_resolved: 4 }, new Date(2027, 0, 11)),
    ).toMatchObject({ late: false, slip: false, percent: 100 });
    expect(
      milestoneRow({ ...base, date: '0001-01-01T00:00:00Z' }).target,
    ).toBeNull();
  });
  it('restores the selected IDs in order, dropping empty entries and duplicates', () => {
    const widget = createQueryWidget({
      source: 'milestones',
      milestoneIds: ['b', 'a', '', 'b'],
    });
    expect(widgetsFromSettings({ widgets: [widget] })[0].milestoneIds).toEqual([
      'b',
      'a',
    ]);
  });
  it('loads one summary per project and preserves accessible milestones if a project becomes unavailable', async () => {
    const directory = ['a', 'a', 'b', 'c'].map((id, i) => ({
      ...base,
      id: 'm' + i,
      container: { id, key: id },
    }));
    const getMilestones = jest.fn((id?: string) =>
      id === 'b'
        ? throwError(() => new Error('Unavailable'))
        : of(id ? directory.filter((m) => m.container.id === id) : directory),
    );
    TestBed.configureTestingModule({
      providers: [
        DashboardMilestonesService,
        { provide: RwDataService, useValue: { getMilestones } },
      ],
    });
    const service = TestBed.inject(DashboardMilestonesService);
    const ids = ['m1', 'm2', 'm0', 'missing'];
    const rows = await firstValueFrom(service.tracked(ids));
    expect(rows.map((row) => row.m.id)).toEqual(['m1', 'm0']);
    expect(getMilestones).toHaveBeenCalledTimes(3);
    service.invalidateDirectory();
    await firstValueFrom(service.tracked(ids));
    expect(getMilestones).toHaveBeenCalledTimes(6);
  });
});
