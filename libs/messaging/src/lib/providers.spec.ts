import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EMPTY, NEVER, of, throwError } from 'rxjs';
import { RwMessagingDataService } from './data/messaging-data.service';
import { RwWebPushService } from './html-notification.service';
import { provideRenwuWebPush } from './providers';

describe('web push startup', () => {
  const getWebPushSettings = jest.fn();
  const create = jest.fn();

  beforeEach(() => {
    jest.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideRenwuWebPush(),
        { provide: RwMessagingDataService, useValue: { getWebPushSettings } },
        { provide: RwWebPushService, useValue: { create } },
      ],
    });
  });
  afterEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  it.each([NEVER, EMPTY, throwError(() => new Error('offline'))])(
    'starts without push settings %#',
    async (response) => {
      getWebPushSettings.mockReturnValue(response);
      const init = TestBed.inject(ApplicationInitStatus);
      await init.donePromise;
      expect(getWebPushSettings).toHaveBeenCalledTimes(1);
      expect(create).not.toHaveBeenCalled();
      jest.advanceTimersByTime(10001);
    },
  );
  it('handles an asynchronously rejected subscription in the background', async () => {
    getWebPushSettings.mockReturnValue(of({ web_push_public: 'key' }));
    create.mockRejectedValue(new Error('unavailable'));
    await TestBed.inject(ApplicationInitStatus).donePromise;
    expect(create).toHaveBeenCalledWith('key');
    await Promise.resolve();
    jest.runOnlyPendingTimers();
  });
});
