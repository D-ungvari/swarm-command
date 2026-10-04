import { expect, test } from '@playwright/test';

test.describe('production subpath smoke checks', () => {
  test('serves the menu at the configured GitHub Pages path', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    const response = await page.goto('/');
    expect(response?.ok()).toBe(true);
    await expect(page.locator('#start-screen h1')).toHaveText('SWARM COMMAND');
    await expect(page.locator('#practice-btn')).toBeVisible();
    await expect(page.locator('#skirmish-btn')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('practice and skirmish entrypoints remain usable at the supported viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');

    await page.getByRole('button', { name: 'PRACTICE' }).click();
    await expect(page.locator('#scenario-browser')).toBeVisible();
    await expect(page.locator('#scenario-list > div')).toHaveCount(10);
    await page.getByRole('button', { name: /Back/ }).click();
    await expect(page.locator('#main-menu')).toBeVisible();

    await page.getByRole('button', { name: 'SKIRMISH VS AI' }).click();
    await expect(page.locator('#skirmish-panel')).toBeVisible();
    await expect(page.locator('#map-select')).toHaveValue('0');
  });

  test('a hidden-tab transition pauses a live match until explicit resume', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByRole('button', { name: 'SKIRMISH VS AI' }).click();
    await page.getByRole('button', { name: 'START' }).click();
    await expect(page.locator('#mode-indicator')).toBeAttached();
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.locator('#mode-indicator')).toBeHidden();

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('#mode-indicator')).toHaveText('⏸ PAUSED');

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('#mode-indicator')).toHaveText('⏸ PAUSED');

    await page.keyboard.press('Escape');
    await expect(page.locator('#mode-indicator')).toBeHidden();
    expect(pageErrors).toEqual([]);
  });
});
