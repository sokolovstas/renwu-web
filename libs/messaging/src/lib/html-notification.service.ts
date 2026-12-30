import { Injectable, inject } from '@angular/core';
import { RwBadgeService } from '@renwu/core';
import { combineLatest, distinctUntilChanged, map } from 'rxjs';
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

    navigator.serviceWorker.ready.then((serviceWorkerRegistration) => {
      const options = {
        userVisibleOnly: true,
        applicationServerKey: this.serverPublicKey,
      };
      if (serviceWorkerRegistration.pushManager) {
        serviceWorkerRegistration.pushManager.subscribe(options).then(
          (pushSubscription) => {
            this.messagingDataService
              .registerWebPushDevice(pushSubscription.toJSON())
              .subscribe();
          },
          (error) => {
            console.error('Could not subscribe to notifications', error);
          },
        );
      }
    });
  }
}
