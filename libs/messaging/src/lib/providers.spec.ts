import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RW_MARKDOWN_MESSAGES } from '@renwu/core';
import { EMPTY, NEVER, of, throwError } from 'rxjs';
import { RwMessagingDataService } from './data/messaging-data.service';
import { RwWebPushService } from './html-notification.service';
import { RwMessageService } from './message.service';
import { provideRenwuMessaging, provideRenwuWebPush } from './providers';

describe('Markdown message quotes', () => {
  it('uses the same data service as the messenger', () => {
    const messages = { getMessage: jest.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRenwuMessaging(),
        { provide: RwMessagingDataService, useValue: messages },
        { provide: RwMessageService, useValue: { create: jest.fn() } },
      ],
    });
    expect(TestBed.inject(RW_MARKDOWN_MESSAGES)).toBe(messages);
  });
});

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
