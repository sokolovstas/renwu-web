import { expect, test } from '@playwright/test';

// A readable fixture is sufficient for layout checks.
const taskKey = process.env['RENWU_TEST_TASK'];
const reader = process.env['RENWU_TEST_SESSION'];
const writer = process.env['RENWU_TEST_WRITER_SESSION'];
const taskUrl = (root: string) =>
  root.replace(/\/$/, '') +
  '/task/list(section:task/' +
  encodeURIComponent(taskKey) +
  ')';

if (taskKey && reader) {
  test.use({ storageState: reader, serviceWorkers: 'block' });

  test('task and comment composer fit the side panel after resize', async ({
    page,
    baseURL,
  }) => {
    await page.goto(taskUrl(baseURL));
    const body = page.locator('form.task-detail .task-body');
    await expect(body.locator('renwu-messaging-input')).toBeVisible();
    for (const width of [1320, 390, 320, 768, 1320]) {
      await page.setViewportSize({ width, height: 830 });
      await expect(body).toBeVisible();
      await expect
        .poll(() => body.evaluate((el) => el.scrollWidth - el.clientWidth))
        .toBe(0);
    }
  });

  // Opt in only with a disposable local task and a second test session.
  if (writer) {
    test('task changes arrive across sessions and catch up after offline edits', async ({
      page,
      browser,
      context,
      baseURL,
    }) => {
      expect(['127.0.0.1', 'localhost', '[::1]']).toContain(
        new URL(baseURL).hostname,
      );
      const other = await browser.newContext({
        storageState: writer,
        serviceWorkers: 'block',
      });
      const second = await other.newPage();
      const selector = 'form.task-detail .task-title textarea';
      const field = page.locator(selector);
      const target = second.locator(selector);
      const url = taskUrl(baseURL);
      await Promise.all([page.goto(url), second.goto(url)]);
      await expect(field).toBeVisible();
      const original = await field.inputValue();
      await expect(target).toHaveValue(original);
      const writes: string[] = [];
      page.on('request', (request) => {
        if (request.method() === 'PUT' && request.url().includes('/issue/'))
          writes.push(request.url());
      });
      const rename = async (title: string) => {
        const saved = second.waitForResponse(
          (r) => r.request().method() === 'PUT' && r.url().includes('/issue/'),
        );
        await target.fill(title);
        await target.press('Tab');
        expect((await saved).ok()).toBe(true);
      };
      try {
        const live = 'Realtime ' + Date.now();
        await rename(live);
        await expect(field).toHaveValue(live);
        await context.setOffline(true);
        await expect
          .poll(() => page.evaluate(() => navigator.onLine))
          .toBe(false);
        const missed = 'Offline ' + Date.now();
        await rename(missed);
        await expect(field).toHaveValue(live);
        await context.setOffline(false);
        await expect(field).toHaveValue(missed, { timeout: 15000 });
        expect(writes).toEqual([]);
      } finally {
        await context.setOffline(false);
        await rename(original);
        await other.close();
      }
    });
  }
}
