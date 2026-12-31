import { TestBed } from '@angular/core/testing';
import {
  Issue,
  RwDataService,
  RwWebsocketService,
  TimeLog,
  WEEK_MS,
} from '@renwu/core';
import { EMPTY, of, Subject } from 'rxjs';
import {
  collectHours,
  weeklyPlan,
  weeklyActual,
  WeeklyLogs,
} from './participation';
import { ParticipationComponent } from './participation.component';

const week = Date.parse('2027-01-04T00:00:00Z');
const entry = (time: number, hours: number, id = 'a'): TimeLog => ({
  author: { id },
  value: hours * 3600,
  date_started: new Date(time).toISOString(),
  completion: 0,
  comment: '',
});
describe('project participation', () => {
  it('honours the Monday override including zero, and ignores inactive workers', () => {
    const member = {
      worker: true,
      occupation_slots: [
        { slot_start: '0001-01-01T00:00:00Z', slot_occupation: 75 },
        { slot_start: new Date(week).toISOString(), slot_occupation: 0 },
      ],
    };
    expect(weeklyPlan(member, week)).toBe(0);
    expect(weeklyPlan(member, week + WEEK_MS)).toBe(75);
    expect(weeklyPlan({ ...member, worker: false }, week)).toBeNull();
    expect(weeklyPlan({ worker: true }, week)).toBeNull();
  });
  it('splits time at UTC week boundaries by author, with explicit zero and absent weeks', () => {
    const logs: WeeklyLogs = new Map(),
      people = new Set(['a']);
    const work: Issue = {
      assignes: [{ id: 'b' }],
      time_logs: [
        entry(week - 3600000, 3),
        entry(week, 4, 'b'),
        entry(week, -5),
      ],
    };
    collectHours(logs, [work], people, true);
    collectHours(
      logs,
      [
        {
          time_logs: [
            entry(week, 6),
            {
              ...entry(week, 2),
              date_started: '0001-01-01T00:00:00Z',
              date_created: new Date(week + WEEK_MS).toISOString(),
            },
          ],
        },
      ],
      people,
      false,
    );
    expect(weeklyActual(logs, 'a', week - WEEK_MS)).toEqual({
      project: 1,
      all: 1,
      percent: 100,
    });
    expect(weeklyActual(logs, 'a', week)).toEqual({
      project: 2,
      all: 8,
      percent: 25,
    });
    expect(weeklyActual(logs, 'a', week + WEEK_MS)?.percent).toBe(0);
    expect(weeklyActual(logs, 'a', week + 2 * WEEK_MS)).toBeNull();
    expect(logs.has('b')).toBe(false);
  });
  function setup() {
    const api = {
      getContainers: jest.fn(() => of([{ id: 'one' }, { id: 'two' }])),
      sendToAPI: jest.fn(),
    };
    TestBed.overrideProvider(RwDataService, { useValue: api });
    const fixture = TestBed.createComponent(ParticipationComponent);
    fixture.componentRef.setInput('project', { id: 'one' });
    fixture.componentRef.setInput('members', [
      {
        user: { id: 'a', full_name: 'Ada' },
        worker: true,
        occupation_slots: [{ slot_occupation: 65 }],
      },
    ]);
    fixture.detectChanges();
    return { api, fixture, chart: fixture.componentInstance };
  }
  it('loads on demand, updates the rendered percentages and navigates without another fetch', () => {
    const { api, fixture, chart } = setup();
    expect(api.getContainers).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('65%');
    api.sendToAPI
      .mockReturnValueOnce(of([{ time_logs: [entry(week, 2)] }]))
      .mockReturnValueOnce(of([{ time_logs: [entry(week, 3)] }]));
    chart.mode(true);
    chart.jump('2027-01-06');
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('40%');
    expect(chart.weeks()[0]).toBe(week);
    const heading = fixture.nativeElement.querySelector('th[title]');
    const cell = fixture.nativeElement.querySelector('td');
    expect(heading.title).toBe('2027-01-04');
    chart.shift(1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('th[title]')).toBe(heading);
    expect(fixture.nativeElement.querySelector('td')).toBe(cell);
    expect(heading.title).toBe('2027-03-01');
    expect(cell.textContent).not.toContain('40%');
    expect(chart.empty()).toBe(true);
    expect(api.sendToAPI).toHaveBeenCalledTimes(2);
  });
  it('recalculates cross-project totals only while the actual-hours chart is active', () => {
    jest.useFakeTimers();
    try {
      const changes = new Subject();
      const watchIssues = jest.fn(() => changes);
      TestBed.overrideProvider(RwWebsocketService, {
        useValue: { watchIssues },
      });
      const { api, fixture, chart } = setup();
      const logTime = () =>
        changes.next({
          type: 'issue_timelog',
          container: 'two',
          issues: [],
          user: '',
        });
      logTime();
      jest.advanceTimersByTime(1600);
      expect(api.getContainers).not.toHaveBeenCalled();
      api.sendToAPI
        .mockReturnValueOnce(of([{ time_logs: [entry(week, 2)] }]))
        .mockReturnValueOnce(of([{ time_logs: [entry(week, 3)] }]))
        .mockReturnValueOnce(of([{ time_logs: [entry(week, 2)] }]))
        .mockReturnValueOnce(of([{ time_logs: [entry(week, 6)] }]));
      chart.mode(true);
      fixture.detectChanges();
      logTime();
      logTime();
      jest.advanceTimersByTime(1600);
      fixture.detectChanges();
      expect(watchIssues).toHaveBeenCalledWith(['*']);
      expect(api.getContainers).toHaveBeenCalledTimes(2);
      expect(weeklyActual(chart.history().totals, 'a', week).percent).toEqual(
        25,
      );
      chart.mode(false);
      fixture.detectChanges();
      logTime();
      jest.advanceTimersByTime(1600);
      expect(api.getContainers).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });
  it('discards partial totals and supports retry after an empty HTTP completion', () => {
    const { api, fixture, chart } = setup();
    api.sendToAPI.mockReturnValueOnce(of([])).mockReturnValueOnce(EMPTY);
    chart.mode(true);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
    api.sendToAPI.mockReturnValue(of([]));
    chart.reload();
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).toBeFalsy();
    expect(chart.empty()).toBe(true);
  });
});
