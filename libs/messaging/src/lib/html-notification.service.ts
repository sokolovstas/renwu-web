import { Injectable, inject } from '@angular/core';
import { RwBadgeService } from '@renwu/core';
import { combineLatest, distinctUntilChanged, firstValueFrom, map } from 'rxjs';
import { RwMessagingDataService } from './data/messaging-data.service';
import { RwMessageService } from './message.service';

@Injectable({
  providedIn: 'root',
})
export class RwWebPushService {
  messagingDataService = inject(RwMessagingDataService);
  messageService = inject(RwMessageService);
  badgeService = inject(RwBadgeService);
  private serverPublicKey = '';

  private trackingBadges = false;

  get permission(): NotificationPermission | 'unsupported' {
    return window.Notification?.permission ?? 'unsupported';
  }

  /** Called from the explicit opt-in action in notification preferences. */
  async requestPermission() {
    if (this.permission !== 'default') return this.permission;
    const permission = await Notification.requestPermission();
    if (permission === 'granted') await this.subscribe();
    return permission;
  }

  async create(serverPublicKey?: string) {
    this.serverPublicKey = serverPublicKey ?? this.serverPublicKey;
    if (this.permission === 'granted') {
      return this.subscribe();
    }
  }

  async subscribe() {
    if (!this.trackingBadges) {
      this.trackingBadges = true;
      combineLatest([
        this.messageService.unreadCount,
        this.messageService.pulseCount,
      ])
        .pipe(
          map(([u, p]) => u + p),
          distinctUntilChanged(),
        )
        .subscribe((c) => this.badgeService.updateBadgeCount(c));
    }
    if (!this.serverPublicKey || !navigator.serviceWorker) {
      return;
    }

    void this.registerDevice();
  }

  private async registerDevice(): Promise<void> {
    try {
      const registration = await navigator.serviceWorker.ready;
      if (!registration.pushManager) return;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.serverPublicKey,
      });
      await firstValueFrom(
        this.messagingDataService.registerWebPushDevice(subscription.toJSON()),
      );
    } catch {
      // A rejected device registration must not break the opt-in flow.
      console.warn('Could not subscribe to notifications');
    }
  }
}
