import { RwCoreSettings } from './settings-token';

describe('deployment endpoints', () => {
  it.each([
    ['dev.renwu.ru', 'dev.renwu.ru'],
    ['renwu.ru', 'renwu.ru'],
    ['dev.renwu.ru.example.com', 'renwu.ru'],
    ['example.org', 'renwu.ru'],
  ])('uses an allowlisted API host on %s', (hostname, root) => {
    const settings = new RwCoreSettings(hostname);

    expect(settings.rootApiUrl).toBe(`https://${root}/api/core/v1`);
    expect(settings.siteLoginUrl).toBe(`https://${root}/login`);
    expect(settings.wsServerUrl).toBe(`wss://${root}/api/websocket/ws`);
    for (const [name, url] of Object.entries(settings)) {
      if (name.endsWith('Url')) expect(new URL(url).hostname).toBe(root);
    }
  });

  it('preserves the explicit local development override', () => {
    const settings = new RwCoreSettings('dev.renwu.ru');
    settings.root = 'localhost:8080';

    expect(settings.rootApiUrl).toBe('http://localhost:8080/api/core/v1');
    expect(settings.wsServerUrl).toBe('ws://localhost:8080/api/websocket/ws');
  });
});

describe('expired sessions', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('uses one login navigation for concurrent failures and preserves the full app URL', () => {
    const settings = new RwCoreSettings('dev.renwu.ru');
    const href =
      'https://dev.renwu.ru/app/timeline?query_hash=x%2By&group=team#today';
    const location = { href, replace: jest.fn() };
    settings.redirectToLogin(location);
    settings.redirectToLogin(location);
    settings.redirectToLogin(location);
    expect(location.replace).toHaveBeenCalledTimes(1);
    const url = new URL(location.replace.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(settings.siteLoginUrl);
    expect(url.searchParams.get('redirect')).toBe(href);
  });

  it('does not copy a URL session token to the sign-in screen', () => {
    const settings = new RwCoreSettings('renwu.ru');
    const location = {
      href: 'https://renwu.ru/app/board?renwu-token=example&query_hash=a',
      replace: jest.fn(),
    };
    settings.redirectToLogin(location);
    expect(
      new URL(location.replace.mock.calls[0][0]).searchParams.get('redirect'),
    ).toBe('https://renwu.ru/app/board?query_hash=a');
  });

  it('avoids a loop at login and allows retry after cancelled navigation', async () => {
    const settings = new RwCoreSettings('renwu.ru');
    const location = {
      href: settings.siteLoginUrl + '?error=1200',
      replace: jest.fn(),
    };
    settings.redirectToLogin(location);
    expect(location.replace).not.toHaveBeenCalled();
    location.href = 'https://renwu.ru/app/';
    settings.redirectToLogin(location);
    const pending = settings.pendingLogin;
    expect(pending).toBeDefined();
    jest.advanceTimersByTime(5000);
    await pending;
    expect(settings.pendingLogin).toBeUndefined();
    settings.redirectToLogin(location);
    expect(location.replace).toHaveBeenCalledTimes(2);
  });
});
