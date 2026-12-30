import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { RwPageComponent } from '@renwu/app-ui';
import {
  RwButtonComponent,
  RwCheckboxComponent,
  RwIconComponent,
  RwToastService,
} from '@renwu/components';
import {
  NotificationSettingsChannels,
  RwDataService,
  RwSettingsService,
  RwUserService,
} from '@renwu/core';
import { RwWebPushService } from '@renwu/messaging';
import { firstValueFrom } from 'rxjs';

type Channel = 'email' | 'push';
type EventKey = keyof NotificationSettingsChannels;

@Component({
  selector: 'renwu-profile-notifications',
  standalone: true,
  imports: [
    RwPageComponent,
    RwCheckboxComponent,
    RwButtonComponent,
    RwIconComponent,
    FormsModule,
    TranslocoPipe,
  ],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsComponent {
  private settings = inject(RwSettingsService);
  private data = inject(RwDataService);
  private users = inject(RwUserService);
  private toast = inject(RwToastService);
  private transloco = inject(TranslocoService);
  private push = inject(RwWebPushService);
  readonly channels = ['email', 'push'] as const;
  readonly groups = (['messaging', 'pulse'] as const).map((id) => ({
    id,
    keys: this.settings.getNotificationsChannelsSection(id) as EventKey[],
  }));
  readonly permission = signal(this.push.permission);
  readonly saving = signal(false);
  readonly requesting = signal(false);
  readonly dirty = signal(false);
  readonly error = signal('');
  private changed = new Set<EventKey>();
  private notifications: NotificationSettingsChannels = {
    ...this.settings.notifications.channels,
  };

  @HostListener('window:focus')
  refreshPermission() {
    this.permission.set(this.push.permission);
  }

  async enablePush() {
    if (this.requesting()) return;
    this.requesting.set(true);
    this.error.set('');
    try {
      await this.push.requestPermission();
      this.refreshPermission();
    } catch {
      this.error.set('profile.push-error');
    } finally {
      this.requesting.set(false);
    }
  }

  getCheckbox(key: EventKey, channel: Channel): boolean {
    return this.notifications[key]?.includes(channel) ?? false;
  }

  groupState(keys: EventKey[], channel: Channel) {
    const count = keys.filter((key) => this.getCheckbox(key, channel)).length;
    return !count ? 'none' : count === keys.length ? 'all' : 'some';
  }

  setCheckbox(keys: EventKey[], channel: Channel, enabled: boolean) {
    for (const key of keys) {
      const values = new Set(this.notifications[key]);
      if (enabled) values.add(channel);
      else values.delete(channel);
      this.notifications[key] = [...values];
      this.changed.add(key);
    }
    this.dirty.set(true);
  }

  async save() {
    if (this.saving() || !this.dirty()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      // The API replaces all settings. Preserve preferences edited on other pages.
      const latest = await firstValueFrom(this.data.getUserSettings(''));
      const channels = { ...latest.notifications?.channels };
      for (const key of this.changed) channels[key] = this.notifications[key];
      const updated = await firstValueFrom(
        this.data.saveUserSettings('', {
          ...latest,
          notifications: {
            ...latest.notifications,
            channels,
          },
        }),
      );
      this.settings.notifications.updateSettings(updated.notifications);
      const user = this.users.currentUser.value;
      if (user?.id) this.users.setUser(user.id, { ...user, settings: updated });
      this.notifications = { ...this.settings.notifications.channels };
      this.changed.clear();
      this.dirty.set(false);
      this.toast.success(
        this.transloco.translate('profile.notification-settings-saved'),
      );
    } catch {
      this.error.set('profile.save-error');
    } finally {
      this.saving.set(false);
    }
  }
}
