/**
 * M8 browser gate (docs/08 M8): audio and feel in a real browser, checked with
 * the debug hook and pixel statistics, never screenshot diffs.
 *
 *  - the Web Audio graph builds while muted, on the first gesture, and the
 *    score follows the scene from the Title through the diorama (with the
 *    affliction layers: the toxicity low-pass and tinnitus) into a battle,
 *    with no console or page errors;
 *  - settings persist: the Low preset, a volume, Reduced Motion and No
 *    Flashes survive a reload in the modal, `__BOJS__.settings()` and the
 *    <html> data attributes, and reach the engine's feel scales and the audio
 *    graph's volumes;
 *  - reduced motion: hit-stop halves (never 0), shake stops, the modal does
 *    not animate; verified by probe and by screenshot;
 *  - the setback overlay tints the screen's edges at Qi Deviation 3;
 *  - human-review screenshots (deviceScaleFactor 2) land in `artifacts/m8/`:
 *    High vs Low in the diorama and a battle, the setback overlay (Qi
 *    Deviation, Heart Demon), the settings modal, reduced motion and a
 *    Breakthrough Flourish.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const OUT = 'artifacts/m8';
mkdirSync(OUT, { recursive: true });

const SETTINGS_KEY = 'bojs.settings.v1';
const COURT = 'zone.outer_courtyard';
const DIORAMA = `scene=diorama&zone=${COURT}&slot=2`;
const BATTLE = 'scene=battle-test&enc=enc.spar_zhao&shot=establishing';

/** Console errors and uncaught page errors (warnings are not failures). */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function boot(page: Page, query: string): Promise<void> {
  await page.goto(`/?seed=jade-0001&${query}`);
  await page.waitForFunction(() => window.__BOJS__?.ready() === true && window.__BOJS__.renderInfo().frames >= 1, undefined, {
    timeout: 30_000,
  });
}

/**
 * Redraws a frozen diorama page once (the same slot again). A frozen page's very
 * first frame draws the void beyond the diorama black and every later frame in
 * the fog's colour (so at M7 too), so comparisons start from a redraw.
 */
async function redraw(page: Page): Promise<void> {
  const frames = await page.evaluate(() => window.__BOJS__!.renderInfo().frames);
  await page.evaluate(() => window.__BOJS__!.setSlot!(2));
  await page.waitForFunction((n) => window.__BOJS__!.renderInfo().frames > n, frames);
  await page.waitForTimeout(400);
}

/** Seeds the saved settings before the app boots. */
async function presetSettings(page: Page, patch: Record<string, unknown>): Promise<void> {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('m8.seeded')) {
        localStorage.setItem(key, value);
        sessionStorage.setItem('m8.seeded', '1');
      }
    },
    [SETTINGS_KEY, JSON.stringify({ version: 1, ...patch })] as const,
  );
}

/** Mean |R − B| and luma over a band at the screen's left and right edges, and over its centre. */
async function edgeStats(page: Page): Promise<{ edgeSplit: number; centreSplit: number }> {
  return page.evaluate(() => {
    const gl = document.querySelector('canvas')!;
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 72;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(gl, 0, 0, 128, 72);
    const { data } = ctx.getImageData(0, 0, 128, 72);
    // Chromatic split shows as neighbouring pixels disagreeing in red vs blue.
    const split = (x0: number, x1: number) => {
      let s = 0;
      let n = 0;
      for (let y = 8; y < 64; y++)
        for (let x = x0; x < x1 - 1; x++) {
          const i = (y * 128 + x) * 4;
          const j = i + 4;
          s += Math.abs(data[i]! - data[j]! - (data[i + 2]! - data[j + 2]!));
          n++;
        }
      return s / n;
    };
    return { edgeSplit: (split(0, 14) + split(114, 128)) / 2, centreSplit: split(50, 78) };
  });
}

test.describe('M8 audio graph', () => {
  test('builds muted on the first gesture and follows Title → Diorama → Battle without errors', async ({ page }) => {
    const errors = watchErrors(page);
    await boot(page, 'mute=1');
    expect(await page.evaluate(() => window.__BOJS__!.scene())).toBe('title');
    // Browsers refuse audio before a gesture: nothing is built yet.
    expect(await page.evaluate(() => window.__BOJS__!.audio.nodes())).toBe(0);

    await page.mouse.click(8, 8);
    await page.waitForFunction(() => window.__BOJS__!.audio().state === 'running', undefined, { timeout: 15_000 });
    const title = await page.evaluate(() => ({ status: window.__BOJS__!.audio(), graph: window.__BOJS__!.audio.graph() }));
    expect(title.status.muted).toBe(true);
    expect(title.graph.built).toBe(true);
    expect(title.graph.muted).toBe(true);
    expect(title.graph.nodes).toBeGreaterThan(0);
    expect(title.graph.fixed).toBeGreaterThan(0);
    expect(title.graph.score.scene).toBe('title');
    expect(title.graph.score.bpm).toBeGreaterThan(0);

    // Into the diorama: the score explores; the afflictions add their layers.
    await page.evaluate(() => window.__BOJS__!.newRun!());
    await page.getByTestId('enter-sect').click();
    await page.waitForFunction(() => window.__BOJS__!.scene() === 'diorama' && window.__BOJS__!.audio.graph().score.scene === 'explore');
    const calm = await page.evaluate(() => window.__BOJS__!.audio.graph());
    expect(calm.nodes).toBeGreaterThan(0);
    expect(calm.lowpassHz).toBeNull();
    expect(calm.tinnitus).toBe(false);
    await page.evaluate(() => window.__BOJS__!.setAfflictions!({ qiDeviation: 3, heartDemon: 3, toxicity: 70 }));
    await page.waitForFunction(() => window.__BOJS__!.audio.graph().tinnitus);
    const afflicted = await page.evaluate(() => window.__BOJS__!.audio.graph());
    expect(afflicted.lowpassHz).toBe(6000);
    expect(afflicted.loops).toBeGreaterThanOrEqual(1);
    expect(afflicted.score.tension).toBeGreaterThan(calm.score.tension);

    // Into a battle: the battle score, still muted, still built.
    await page.evaluate(() => window.__BOJS__!.startBattle!('enc.boar_thicket' as never));
    await page.waitForFunction(() => window.__BOJS__!.battle() !== null && window.__BOJS__!.audio.graph().score.scene === 'battle');
    const battle = await page.evaluate(() => ({ status: window.__BOJS__!.audio(), graph: window.__BOJS__!.audio.graph() }));
    expect(battle.status.muted).toBe(true);
    expect(battle.graph.nodes).toBeGreaterThan(0);
    expect(battle.graph.score.tension).toBeGreaterThanOrEqual(1);
    expect(battle.graph.score.bpm).toBeGreaterThan(title.graph.score.bpm!);

    expect(errors).toEqual([]);
  });
});

test.describe('M8 settings', () => {
  test('Low, a volume, Reduced Motion and No Flashes persist across a reload', async ({ page }) => {
    const errors = watchErrors(page);
    await boot(page, 'freeze=1&mute=1');
    expect(await page.evaluate(() => window.__BOJS__!.settings())).toMatchObject({ quality: 'high', reducedMotion: false, noFlashes: false });

    await page.getByTestId('open-settings').click();
    await expect(page.getByTestId('settings-modal')).toBeVisible();
    await page.getByTestId('quality-low').click();
    await page.getByTestId('volume-master').fill('35');
    await page.getByTestId('setting-reduced-motion').check();
    await page.getByTestId('setting-no-flashes').check();
    await expect(page.getByTestId('setting-shake')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('settings-modal')).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k) !== null, SETTINGS_KEY)).toBe(true);
    // Settings are the player's, never the disciple's: no run was saved.
    expect(await page.evaluate(() => localStorage.getItem('bojs.run.v1'))).toBeNull();

    await page.reload();
    await page.waitForFunction(() => window.__BOJS__?.ready() === true, undefined, { timeout: 30_000 });
    const after = await page.evaluate(() => window.__BOJS__!.settings());
    expect(after).toMatchObject({ quality: 'low', volume: { master: 0.35 }, reducedMotion: true, noFlashes: true, open: false });
    expect(after.feel).toMatchObject({ hitStop: 0.5, shake: 0, flash: 0, grain: false, pulse: false, dilation: false });
    const root = page.locator('html');
    await expect(root).toHaveAttribute('data-quality', 'low');
    await expect(root).toHaveAttribute('data-reduced-motion', 'true');
    await expect(root).toHaveAttribute('data-no-flashes', 'true');

    await page.getByTestId('open-settings').click();
    await expect(page.getByTestId('quality-low')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('volume-master')).toHaveValue('35');
    await expect(page.getByTestId('setting-reduced-motion')).toBeChecked();
    await expect(page.getByTestId('setting-no-flashes')).toBeChecked();
    await page.getByTestId('settings-close').click();

    // The saved volume reaches the audio engine once it is built.
    await page.mouse.click(8, 8);
    await page.waitForFunction(() => window.__BOJS__!.audio.graph().built);
    expect(await page.evaluate(() => window.__BOJS__!.audio.graph().volumes.master)).toBeCloseTo(0.35, 6);
    expect(errors).toEqual([]);
  });

  test('the HUD opens the same modal; its Sound button and the Mute box agree', async ({ page }) => {
    const errors = watchErrors(page);
    await boot(page, `${DIORAMA}&freeze=1`);
    await page.getByTestId('hud-settings').click();
    await expect(page.getByTestId('settings-modal')).toBeVisible();
    // freeze=1 mutes the session: the box shows it.
    await expect(page.getByTestId('setting-muted')).toBeChecked();
    await page.getByTestId('setting-muted').uncheck();
    expect(await page.evaluate(() => window.__BOJS__!.settings().muted)).toBe(false);
    expect(await page.evaluate(() => window.__BOJS__!.audio().muted)).toBe(false);
    await page.getByTestId('settings-close').click();
    await page.getByTestId('sound').click();
    expect(await page.evaluate(() => window.__BOJS__!.settings().muted)).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe('M8 feel', () => {
  test('the setback overlay splits the edges at Qi Deviation 3 and leaves the centre', async ({ page }) => {
    await boot(page, `${DIORAMA}&freeze=1`);
    await redraw(page);
    const clear = await edgeStats(page);
    const frames = await page.evaluate(() => window.__BOJS__!.renderInfo().frames);
    await page.evaluate(() => window.__BOJS__!.setAfflictions!({ qiDeviation: 3 }));
    await page.waitForFunction((n) => window.__BOJS__!.renderInfo().frames > n, frames);
    await page.waitForTimeout(500);
    const split = await edgeStats(page);
    expect(split.edgeSplit).toBeGreaterThan(clear.edgeSplit * 1.3);
    // The centre (where the disciple stands) stays clean.
    expect(Math.abs(split.centreSplit - clear.centreSplit)).toBeLessThan(clear.centreSplit * 0.25 + 1);
  });
});

test.describe('M8 screenshots', () => {
  test.use({ deviceScaleFactor: 2 });

  for (const quality of ['high', 'low'] as const) {
    test(`${quality}: the diorama and a battle`, async ({ page }) => {
      await presetSettings(page, { quality });
      await boot(page, `${DIORAMA}&freeze=1`);
      expect(await page.evaluate(() => window.__BOJS__!.settings().quality)).toBe(quality);
      await redraw(page);
      await page.screenshot({ path: `${OUT}/diorama-${quality}.png` });
      await boot(page, `${BATTLE}&freeze=1&mute=1`);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/battle-${quality}.png` });
    });
  }

  test('setback overlay: Qi Deviation and Heart Demon', async ({ page }) => {
    await boot(page, `${DIORAMA}&freeze=1`);
    for (const [name, afflictions] of [
      ['setback-qd', { qiDeviation: 3, heartDemon: 0 }],
      ['setback-hd', { qiDeviation: 0, heartDemon: 5 }],
    ] as const) {
      const frames = await page.evaluate(() => window.__BOJS__!.renderInfo().frames);
      await page.evaluate((a) => window.__BOJS__!.setAfflictions!(a), afflictions);
      await page.waitForFunction((n) => window.__BOJS__!.renderInfo().frames > n, frames);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${OUT}/${name}.png` });
    }
  });

  test('the settings modal over the diorama', async ({ page }) => {
    await boot(page, `${DIORAMA}&freeze=1`);
    await page.getByTestId('hud-settings').click();
    await expect(page.getByTestId('settings-modal')).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/settings-modal.png` });
  });

  test('reduced motion: verified by probe and screenshot', async ({ page }) => {
    await presetSettings(page, { reducedMotion: true, noFlashes: true });
    await boot(page, `${DIORAMA}&freeze=1`);
    const s = await page.evaluate(() => window.__BOJS__!.settings());
    expect(s.feel.hitStop).toBe(0.5);
    expect(s.feel.hitStop).toBeGreaterThan(0);
    expect(s.feel.shake).toBe(0);
    expect(s.feel.pulse).toBe(false);
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
    await page.getByTestId('hud-settings').click();
    // The scroll does not unfurl under reduced motion.
    const animation = await page.getByTestId('settings-modal').evaluate((el) => getComputedStyle(el).animationName);
    expect(animation).toBe('none');
    await expect(page.getByTestId('setting-shake')).toBeDisabled();
    await page.screenshot({ path: `${OUT}/reduced-motion.png` });
  });

  test('a Breakthrough Flourish, live', async ({ page }) => {
    const errors = watchErrors(page);
    await boot(page, `${DIORAMA}&mute=1`);
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__BOJS__!.flourish!());
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${OUT}/flourish.png` });
    expect(errors).toEqual([]);
  });
});
