/**
 * M0 browser gate (docs/01 §7.3): the app boots, the HUD is driven by the
 * headless core, the debug hook reports readiness, and the WebGL diorama has
 * actually drawn something. Uses statistic pixel probes, not screenshot diffs.
 */
import { expect, test, type Page } from '@playwright/test';

const BOOT_URL = '/?seed=jade-0001&freeze=1';

async function waitForScene(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__BOJS__?.ready() === true, undefined, { timeout: 30_000 });
}

/** Draw the WebGL canvas into a 64×64 2D canvas and return luma statistics. */
async function probeCanvas(page: Page): Promise<{ width: number; height: number; mean: number; std: number; opaque: number }> {
  return page.evaluate(() => {
    const gl = document.querySelector('canvas');
    if (!gl) throw new Error('no canvas');
    const probe = document.createElement('canvas');
    probe.width = 64;
    probe.height = 64;
    const ctx = probe.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    ctx.drawImage(gl, 0, 0, 64, 64);
    const { data } = ctx.getImageData(0, 0, 64, 64);
    const lumas: number[] = [];
    let opaque = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] ?? 0;
      const g = data[i + 1] ?? 0;
      const b = data[i + 2] ?? 0;
      const a = data[i + 3] ?? 0;
      if (a > 0) opaque++;
      lumas.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
    }
    const mean = lumas.reduce((s, v) => s + v, 0) / lumas.length;
    const variance = lumas.reduce((s, v) => s + (v - mean) ** 2, 0) / lumas.length;
    return { width: gl.width, height: gl.height, mean, std: Math.sqrt(variance), opaque };
  });
}

test.describe('M0 boot', () => {
  test('title, HUD and debug hook come up deterministically', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));

    await page.goto(BOOT_URL);
    await expect(page.getByTestId('title')).toHaveText('Blood on the Jade Steps');
    await expect(page.getByTestId('slot-label')).toHaveText('Day 1 · Dawn');
    await waitForScene(page);

    const hook = await page.evaluate(() => ({
      version: window.__BOJS__?.coreApiVersion,
      seed: window.__BOJS__?.seed(),
      slot: window.__BOJS__?.previewSlot(),
    }));
    expect(hook).toEqual({ version: '0.6.0', seed: 'jade-0001', slot: 0 });

    // The omen is chosen by the seeded core PRNG: same seed → same omen after reload.
    const omen = (await page.getByTestId('omen').textContent())?.trim() ?? '';
    expect(omen.length).toBeGreaterThan(10);
    await page.reload();
    await expect(page.getByTestId('omen')).toHaveText(omen);

    // Core calendar drives the HUD.
    await page.getByRole('button', { name: 'Advance slot' }).click();
    await expect(page.getByTestId('slot-label')).toHaveText('Day 1 · Morning');
    expect(await page.evaluate(() => window.__BOJS__?.previewSlot())).toBe(1);

    expect(pageErrors).toEqual([]);
  });

  test('the HD-2D diorama renders non-blank pixels', async ({ page }) => {
    await page.goto(BOOT_URL);
    await waitForScene(page);

    // Demand frameloop renders after creation; poll until the frame has content.
    await expect
      .poll(async () => (await probeCanvas(page)).std, { timeout: 20_000, message: 'canvas luma variance' })
      .toBeGreaterThan(4);

    const stats = await probeCanvas(page);
    expect(stats.width).toBeGreaterThan(0);
    expect(stats.height).toBeGreaterThan(0);
    expect(stats.opaque).toBe(64 * 64);
    // Neither a black nor a white screen: post-processing produced a lit scene.
    expect(stats.mean).toBeGreaterThan(8);
    expect(stats.mean).toBeLessThan(247);
  });
});
