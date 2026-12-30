import { watchStartup } from './startup';

describe('startup recovery', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    document.body.innerHTML = '<div class="preloader"></div>';
  });
  afterEach(() => {
    document.body.replaceChildren();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('keeps a deep link on failure and never renders the raw error', async () => {
    history.replaceState(null, '', '/project?issue=TEST-1#details');
    await watchStartup(Promise.reject(new Error('internal details')));
    const link = document.querySelector<HTMLAnchorElement>('[role=alert] a');
    expect(link?.href).toBe(location.href);
    expect(document.activeElement).toBe(link);
    expect(document.body.textContent).not.toContain('internal details');
    jest.advanceTimersByTime(16000);
    expect(document.querySelectorAll('.startup-status')).toHaveLength(1);
    history.replaceState(null, '', '/');
  });

  it('offers recovery for slow requests and replaces it on failure', async () => {
    let fail: () => void;
    const result = watchStartup(
      new Promise<void>((_, reject) => {
        fail = reject;
      }),
    );
    jest.advanceTimersByTime(15000);
    expect(document.querySelector('[role=status] a')).toBeTruthy();
    fail();
    await result;
    expect(document.querySelector('[role=status]')).toBeNull();
    expect(document.querySelector('[role=alert]')).toBeTruthy();
  });

  it('leaves normal starts alone', async () => {
    await watchStartup(Promise.resolve());
    jest.advanceTimersByTime(16000);
    expect(document.querySelector('.startup-status')).toBeNull();
  });
});
