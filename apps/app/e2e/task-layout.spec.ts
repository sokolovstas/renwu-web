import { expect, test } from '@playwright/test';

// Point the shell at a test session with comments enabled on an existing task.
const taskKey = process.env['RENWU_TEST_TASK'];
test.use({ storageState: process.env['RENWU_TEST_SESSION'] });
test.skip(!taskKey, 'Set RENWU_TEST_TASK to a readable fixture task');

test('task and comment composer fit the side panel after resize', async ({
  page,
  baseURL,
}) => {
  const root = baseURL?.replace(/\/$/, '') || '';
  await page.goto(
    root + '/task/list(section:task/' + encodeURIComponent(taskKey) + ')',
  );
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
