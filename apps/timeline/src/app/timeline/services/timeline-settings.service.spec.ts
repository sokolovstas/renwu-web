import { TestBed } from '@angular/core/testing';
import {
  RwIssueDateTimeService,
  RwSettingsService,
  RwUserService,
} from '@renwu/core';
import { Subject, of } from 'rxjs';
import { TimelineSettingsService } from './timeline-settings.service';

describe('timeline row preferences', () => {
  const key = 'renwu_timeline_settings_row-test';
  const updated = new Subject<void>();
  const user = {
    settings: { timeline: {} },
    updated,
    saveInlocalStorage: jest.fn(),
  };
  let service: TimelineSettingsService;

  beforeEach(() => {
    user.settings.timeline = { issueRowHeightPx: 36 };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RwUserService,
          useValue: { currentUserValue: { id: 'row-test' } },
        },
        {
          provide: RwSettingsService,
          useValue: { user, userID: 'row-test', saveSettings: () => of(true) },
        },
        {
          provide: RwIssueDateTimeService,
          useValue: { issueDateTime: { hours24InDay: true } },
        },
      ],
    });
    service = TestBed.inject(TimelineSettingsService);
    service.initSettings();
  });

  afterEach(() => localStorage.removeItem(key));

  it('stores a compact mobile height independently of the desktop preference', () => {
    service.setIssueRowHeightPx(24, true);
    service.setGrouping('status');
    expect(user.settings.timeline).toMatchObject({
      issueRowHeightPx: 36,
      mobileIssueRowHeightPx: 24,
    });
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
      issueRowHeightPx: 36,
      mobileIssueRowHeightPx: 24,
    });
    service.setIssueRowHeightPx(22);
    service.initSettings();
    expect(service.getTimeline()).toMatchObject({
      issueRowHeightPx: 22,
      mobileIssueRowHeightPx: 24,
    });
  });

  it('allows legacy profiles and normalizes invalid mobile heights on sync', () => {
    expect(service.getTimeline().mobileIssueRowHeightPx).toBeUndefined();
    for (const [input, expected] of [
      [10, 24],
      [31, 32],
      [96, 56],
    ]) {
      user.settings.timeline = {
        issueRowHeightPx: 36,
        mobileIssueRowHeightPx: input,
      };
      updated.next();
      expect(service.getTimeline().mobileIssueRowHeightPx).toBe(expected);
    }
  });
});
