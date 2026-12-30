import {
  APP_INITIALIZER,
  EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  Provider,
} from '@angular/core';
import { RW_MARKDOWN_MESSAGES } from '@renwu/core';
import { EMPTY, catchError, switchMap, timeout } from 'rxjs';
import { RwMessagingDataService } from './data/messaging-data.service';
import { RwWebPushService } from './html-notification.service';
import { RwMessageService } from './message.service';

function initMessenger(): () => Promise<void> {
  const messageService = inject(RwMessageService);

  return async (): Promise<void> => {
    messageService.create();
  };
}

function initWebPushApp(): () => void {
  const dataService = inject(RwMessagingDataService);
  const pushService = inject(RwWebPushService);

  // Notifications are optional. Never hold application bootstrap on a worker
  // becoming ready, a slow settings request or a denied push subscription.
  return () => {
    dataService
      .getWebPushSettings()
      .pipe(
        timeout({ first: 10000 }),
        switchMap((settings) => pushService.create(settings.web_push_public)),
        catchError(() => EMPTY),
      )
      .subscribe();
  };
}

export function provideRenwuMessaging(): EnvironmentProviders {
  const providers: Provider[] = [
    { provide: RW_MARKDOWN_MESSAGES, useExisting: RwMessagingDataService },
    {
      provide: APP_INITIALIZER,
      useFactory: initMessenger,
      multi: true,
    },
  ];

  return makeEnvironmentProviders(providers);
}

export function provideRenwuWebPush(): EnvironmentProviders {
  const providers: Provider[] = [
    {
      provide: APP_INITIALIZER,
      useFactory: initWebPushApp,
      multi: true,
    },
  ];

  return makeEnvironmentProviders(providers);
}
