import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AppDateFormat, RwDatePipe } from '@renwu/components';
import { of, Subject, throwError } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { AppThemes, UserSettingsServer } from './settings.model';
import { RwSettingsService } from './settings.service';

describe('RwSettingsService', () => {
  let service: RwSettingsService;
  let remote: Subject<UserSettingsServer>;
  let data: { saveUserSettings: jest.Mock };
  const key = 'renwu_user_settings_test';
  beforeEach(() => {
    remote = new Subject();
    data = { saveUserSettings: jest.fn() };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: RwDataService,
          useValue: {
            ...data,
            getSettings: () => of({}),
            getUserSettings: () => remote,
          },
        },
      ],
    });
    service = TestBed.inject(RwSettingsService);
    localStorage.setItem(
      key,
      JSON.stringify({ theme: 'dark', tasks_view: 'list' }),
    );
  });
  afterEach(() => localStorage.removeItem(key));

  it('keeps defaults during the login redirect when both settings calls return 401', () => {
    jest.useFakeTimers();
    try {
      const unauthorized = new HttpErrorResponse({ status: 401 });
      const api = TestBed.inject(RwDataService);
      jest
        .spyOn(api, 'getSettings')
        .mockReturnValue(throwError(() => unauthorized));
      service.loadSettings();
      remote.error(unauthorized);
      jest.runOnlyPendingTimers();
      service.init('test');
      expect(service.user.settings.theme).toBe('dark');
      expect(data.saveUserSettings).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([true, false])(
    'restores server preferences if they arrive before init: %s',
    (early) => {
      const prefs = {
        time_zone_name: 'Europe/Moscow',
        notifications: { channels: { messages: ['email'] } },
        profile: Object.freeze({
          theme: AppThemes.LIGHT,
          formats: AppDateFormat.RU,
          send_with_modifier_key: true,
          relative_dates: false,
        }),
      } as UserSettingsServer;
      service.loadSettings();
      if (early) remote.next(prefs);
      service.init('test');
      if (!early) remote.next(prefs);
      expect(service.user.settings).toMatchObject({
        ...prefs.profile,
        tasks_view: 'list',
      });
      expect(service.user.time_zone_name).toBe('Europe/Moscow');
      expect(service.notifications.channels.messages).toEqual(['email']);
      expect(RwDatePipe.locale.code).toBe('ru');
      expect(JSON.parse(localStorage.getItem(key))).toMatchObject(
        prefs.profile,
      );
      expect(localStorage.getItem('renwu_user_settings_undefined')).toBeNull();
      expect(data.saveUserSettings).not.toHaveBeenCalled();
    },
  );

  it('applies the latest response and ignores a delayed earlier save', () => {
    service.init('test');
    const older = new Subject<UserSettingsServer>();
    const next = service.getDefaultSettings();
    next.profile.relative_dates = false;
    data.saveUserSettings
      .mockReturnValueOnce(older)
      .mockReturnValueOnce(of(next));
    const updated = jest.fn();
    service.user.updated.subscribe(updated);
    service.saveSettings().subscribe();
    service.saveSettings().subscribe();
    older.next(service.getDefaultSettings());
    expect(service.user.relative_dates).toBe(false);
    expect(updated).toHaveBeenCalledTimes(1);
  });

  it('notifies the active view when a local detail preference changes', () => {
    service.init('test');
    const updated = jest.fn();
    service.user.updated.subscribe(updated);
    service.user.last_used_container = { id: 'p' };
    expect(updated).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem(key)).last_used_container).toEqual({
      id: 'p',
    });
    expect(data.saveUserSettings).not.toHaveBeenCalled();
  });
});
