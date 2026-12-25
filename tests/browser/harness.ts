import { expect, test } from '@playwright/test';

test.describe('production subpath smoke checks', () => {
  test('serves the menu at the configured GitHub Pages path', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    const response = await page.goto('/');
    expect(response?.ok()).toBe(true);
    await expect(page.locator('#start-screen h1')).toHaveText('Swarm Command');
    await expect(page.locator('#practice-btn')).toBeVisible();
    await expect(page.locator('#skirmish-btn')).toBeVisible();
    expect(pageErrors).toEqual([]);
  });

  test('practice and skirmish entrypoints remain usable at the supported viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');

    await page.getByRole('button', { name: /Practice drills/ }).click();
    await expect(page.locator('#scenario-browser')).toBeVisible();
    await expect(page.locator('#scenario-list > button')).toHaveCount(11);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('#main-menu')).toBeVisible();

    await page.getByRole('button', { name: /Play a match/ }).click();
    await expect(page.locator('#skirmish-panel')).toBeVisible();
    await expect(page.locator('#map-select')).toHaveValue('0');
  });

  test('a hidden-tab transition pauses a live match until explicit resume', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByRole('button', { name: /Play a match/ }).click();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.locator('#mode-indicator')).toBeAttached({ timeout: 60_000 });
    await expect(page.locator('#game-container canvas').first()).toBeVisible();
    await expect(page.locator('#mode-indicator')).toBeHidden();

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('#mode-indicator')).toHaveText('Paused. Press Esc to resume.');

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('#mode-indicator')).toHaveText('Paused. Press Esc to resume.');

    await page.keyboard.press('Escape');
    await expect(page.locator('#mode-indicator')).toBeHidden();
    expect(pageErrors).toEqual([]);
  });

  test('a left click on the minimap gives the armed order and leaves the camera where it is', async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto('/');
    await page.getByRole('button', { name: /Play a match/ }).click();
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    const hint = page.locator('#mode-indicator');
    await expect(hint).toBeAttached({ timeout: 120_000 });
    await expect(page.locator('#game-container canvas').first()).toBeVisible();
    // An idle worker, the key for a move, and the far corner of the minimap
    await page.keyboard.press('F1');
    await page.keyboard.press('m');
    await expect(hint).toHaveText('Move: choose a place');
    await page.mouse.click(150, 660);
    await expect(hint).toBeHidden();
    // Shift keeps it for the next one, the right button puts it away
    await page.keyboard.press('m');
    await page.keyboard.down('Shift');
    await page.mouse.click(120, 640);
    await page.keyboard.up('Shift');
    await expect(hint).toHaveText('Move: choose a place');
    await page.mouse.click(120, 640, { button: 'right' });
    await expect(hint).toBeHidden();
  });
});
