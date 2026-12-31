import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { catchError, EMPTY, Observable, of, tap, throwError } from 'rxjs';
import { SystemSettings } from '../data/common.model';

import { RwDataService } from '../data/data.service';
import { NotificationsSettings } from './settings-notification';
import { UserSettings } from './settings-user';
import { UserSettingsServer } from './settings.model';

@Injectable({
  providedIn: 'root',
})
export class RwSettingsService {
  private dataService = inject(RwDataService);
  private pending: UserSettingsServer | undefined;
  private revision = 0;

  settings: SystemSettings;
  user: UserSettings = new UserSettings(this);
  notifications: NotificationsSettings = new NotificationsSettings(this);
  userID: string;
  init(userID: string) {
    this.userID = userID;
    this.revision++;
    this.user = UserSettings.load(this);
    if (this.pending) this.applySettings(this.pending);
    this.pending = undefined;
    return of(true);
  }
  resetUserSettings(): Observable<UserSettingsServer> {
    localStorage.removeItem(`renwu_user_settings_${this.userID}`);
    this.user = UserSettings.load(this);
    return this.saveSettings();
  }
  resetAllSettings(): Observable<UserSettingsServer> {
    localStorage.removeItem(`renwu_timeline_settings_${this.userID}`);
    localStorage.removeItem(`renwu_column_width_${this.userID}`);
    localStorage.removeItem(`renwu_user_settings_${this.userID}`);
    this.user = UserSettings.load(this);
    return this.saveSettings();
  }

  loadSettings(): void {
    // RwDataService already redirected to login. Complete the pending
    // startup reads without turning that redirect into unhandled errors.
    const onLoginRedirect = (error: unknown) =>
      error instanceof HttpErrorResponse && error.status === 401
        ? EMPTY
        : throwError(() => error);
    this.dataService
      .getSettings('system')
      .pipe(catchError(onLoginRedirect))
      .subscribe((data) => {
        this.settings = data;
      });
    this.dataService
      .getUserSettings('')
      .pipe(catchError(onLoginRedirect))
      .subscribe((data) => {
        // The settings request and the current user are loaded concurrently.
        if (this.userID) this.applySettings(data);
        else this.pending = data;
      });
  }

  applySettings(settings: UserSettingsServer): void {
    if (!settings) return;
    this.revision++;
    if (settings.time_zone_name)
      this.user.time_zone_name = settings.time_zone_name;
    this.notifications.updateSettings(settings.notifications);
    this.user.updateProfileSettings(settings.profile);
  }

  saveSettings() {
    const revision = ++this.revision;
    const settingsForSave: UserSettingsServer = {
      time_zone_name: this.user.time_zone_name,
      profile: this.user.settings,
      notifications: this.notifications.settings,
    };
    return this.dataService.saveUserSettings('', settingsForSave).pipe(
      tap((data) => {
        if (revision === this.revision) this.applySettings(data);
      }),
    );
  }

  getDefaultSettings(): UserSettingsServer {
    return {
      time_zone_name: new UserSettings(this).time_zone_name,
      profile: new UserSettings(this).settings,
      notifications: new NotificationsSettings(this).settings,
    };
  }
  getNotificationsChannelsSection(section: 'messaging' | 'pulse'): string[] {
    switch (section) {
      case 'messaging':
        return Object.keys(this.notifications.channels).filter((v) =>
          ['mention_messages', 'messages'].includes(v),
        );
      case 'pulse':
        return Object.keys(this.notifications.channels).filter(
          (v) => !['mention_messages', 'messages'].includes(v),
        );
    }
  }
}
