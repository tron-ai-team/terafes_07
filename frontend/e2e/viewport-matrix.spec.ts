import { test, expect } from '@playwright/test';
const widths = [320, 360, 375, 390, 430, 768, 1024, 1440];

for (const width of widths) {
  test(`home has no horizontal overflow at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
    await page.screenshot({ path: testInfo.outputPath(`home-${width}.png`) });
  });

  test(`guest chat usable at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/chat');
    await expect(page.getByRole('heading', { name: /sign in required|ログインが必要/i })).toBeVisible();
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
    await page.screenshot({ path: testInfo.outputPath(`chat-guest-${width}.png`) });
  });
}
