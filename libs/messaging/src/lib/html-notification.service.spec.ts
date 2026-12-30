import { TestBed } from '@angular/core/testing';
import { RwBadgeService } from '@renwu/core';
import { RwMessagingDataService } from './data/messaging-data.service';
import { RwWebPushService } from './html-notification.service';
import { RwMessageService } from './message.service';

describe('browser notification permission', () => {
  let service: RwWebPushService;
  const notification = Object.getOwnPropertyDescriptor(window, 'Notification');
  const requestPermission = jest.fn();

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: RwMessagingDataService, useValue: {} },
        { provide: RwMessageService, useValue: {} },
        { provide: RwBadgeService, useValue: {} },
      ],
    });
    service = TestBed.inject(RwWebPushService);
    jest.spyOn(service, 'subscribe').mockResolvedValue(undefined);
    requestPermission.mockReset();
  });

  afterEach(() => {
    if (notification)
      Object.defineProperty(window, 'Notification', notification);
    else Reflect.deleteProperty(window, 'Notification');
  });

  it.each(['default', 'denied', 'granted'])(
    'starts silently when permission is %s',
    async (permission) => {
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        value: { permission, requestPermission },
      });
      await service.create();
      expect(requestPermission).not.toHaveBeenCalled();
      expect(service.subscribe).toHaveBeenCalledTimes(
        permission === 'granted' ? 1 : 0,
      );
    },
  );

  it('subscribes after explicit approval', async () => {
    requestPermission.mockResolvedValue('granted');
    Object.defineProperty(window, 'Notification', {
      configurable: true,
      value: { permission: 'default', requestPermission },
    });
    await service.requestPermission();
    expect(service.subscribe).toHaveBeenCalledTimes(1);
  });
});
