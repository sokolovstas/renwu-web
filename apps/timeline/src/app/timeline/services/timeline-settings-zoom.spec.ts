import { TestBed } from '@angular/core/testing';
import {
  RwIssueDateTimeService,
  RwSettingsService,
  RwUserService,
  TimelineTicksId as Tick,
} from '@renwu/core';
import { TimelineSettingsService } from './timeline-settings.service';

describe('timeline zoom', () => {
  let service: TimelineSettingsService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: RwUserService, useValue: {} },
        { provide: RwSettingsService, useValue: {} },
        { provide: RwIssueDateTimeService, useValue: { issueDateTime: {} } },
      ],
    });
    service = TestBed.inject(TimelineSettingsService);
  });

  it.each([
    [Tick.DAY, 100, 1.1, Tick.DAY, 110],
    [Tick.DAY, 50, 0.9, Tick.WEEK, 195],
    [Tick.WEEK, 200, 1.1, Tick.DAY, 70],
    [Tick.DAY, 200, 1.2, Tick.DAY, 200],
    [Tick.QUARTER, 50, 0.8, Tick.QUARTER, 50],
  ] as const)(
    'keeps wheel behaviour at %s %i%% × %d',
    (tick, value, factor, expected, percent) => {
      service.setScaleTick(tick);
      service.setScaleValue(value);
      service.applyGestureZoomFactor(factor, { persist: false });
      expect(service.getTimeline()).toMatchObject({
        scaleTick: expected,
        scaleValue: percent,
      });
    },
  );

  it('uses the start of the pinch instead of accumulating rounded deltas', () => {
    const from = service.getTimeline();
    for (const factor of [1.001, 1.015, 1.1, 1.15, 1.25]) {
      service.applyGestureZoomFactor(factor, { persist: false, from });
    }
    expect(service.getTimeline().scaleValue).toBe(125);
    service.applyGestureZoomFactor(1, { persist: false, from });
    expect(service.getTimeline().scale).toBe(from.scale);
  });

  it.each([
    [Tick.DAY, 50, 0.8, Tick.WEEK],
    [Tick.WEEK, 200, 1.2, Tick.DAY],
    [Tick.WEEK, 50, 0.9, Tick.QUARTER],
    [Tick.QUARTER, 200, 1.1, Tick.WEEK],
  ] as const)(
    'keeps the direction of a pinch crossing %s at %i%%',
    (tick, value, factor, expected) => {
      service.setScaleTick(tick);
      service.setScaleValue(value);
      const from = service.getTimeline();
      service.applyGestureZoomFactor(factor, { persist: false, from });
      expect(service.getTimeline().scaleTick).toBe(expected);
      expect(service.getTimeline().scale < from.scale).toBe(factor > 1);
      service.applyGestureZoomFactor(1, { persist: false, from });
      expect(service.getTimeline().scale).toBe(from.scale);
    },
  );

  it('ignores non-finite or non-positive factors', () => {
    const from = service.getTimeline();
    for (const factor of [NaN, Infinity, -1, 0]) {
      expect(service.applyGestureZoomFactor(factor, { from })).toBe(false);
    }
    expect(service.getTimeline()).toBe(from);
  });
});
