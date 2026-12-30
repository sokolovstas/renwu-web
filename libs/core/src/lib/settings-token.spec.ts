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
