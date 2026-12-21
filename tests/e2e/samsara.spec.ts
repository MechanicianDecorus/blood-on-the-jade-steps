/**
 * M7 browser gate (docs/08 M7): the Drowned Moon and the Wheel in a real browser.
 *
 *  - two lives: life 1 finds the Moon-Drinking Pool (the Glimpse, earned even
 *    when the disciple walks away) and ends; the store concludes it (meta saved,
 *    the run save cleared); the Wheel shows the epitaph and the lit star; "Begin
 *    another life" opens creation, where the Frost Root the Glimpse unlocked is
 *    selectable, and life 2 starts on it (checked through `__BOJS__.state()`);
 *  - the Drowned Moon: the Mountain Gate, Day 15 Night, clear, with clues; the
 *    pool is found by walking onto it; the kneel prompt opens the trial; every
 *    stroke is answered as its mirror through the keyboard; the Altar gives the
 *    Scabbard, worn at once. The pool shot stays within the draw budget (≤ 150
 *    calls) and the page logs no console error. That life ends too: the Wheel
 *    lights two stars, and creation Step 5 carries Moon Inheritor at its price
 *    (burden 2 → Heart Demon 1) into a life that knows every clue from Day 1;
 *  - arena.moon_pool at night: the pool and its giant drowned moon, within budget.
 *
 * Dev patches set the stage (clues, the day's weather, the slot, the tile):
 * the clue sources themselves are proven in Vitest (tests/core/qiyu). Pages are
 * frozen, so the trial advances through `__BOJS__.minigameAdvance` while the
 * answers go through the trial's real keymap. Human-review screenshots at
 * deviceScaleFactor 2 land in artifacts/samsara.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { STORAGE_KEYS } from '../../src/core/constants.ts';
import { mirror, type TrialDirection } from '../../src/core/qiyu/trial.ts';

const OUT = 'artifacts/samsara';
const DRAW_BUDGET = { calls: 150, triangles: 120_000 } as const;
/** Day 15, Night: (15 − 1) × 4 + 3. */
const NIGHT_15 = 59;
/** The tile west of the pool's near edge (the spot is (24,3)–(25,3)). */
const BESIDE_POOL = { x: 23, y: 3 } as const;
const ARROW: Readonly<Record<TrialDirection, string>> = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' };

test.use({ deviceScaleFactor: 2 });
test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` });

/** A fresh profile and no run: the first life of a new player. */
async function freshProfile(page: Page, errors: string[]): Promise<void> {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/?seed=jade-0001&freeze=1&mute=1');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.__BOJS__?.ready() === true && window.__BOJS__.renderInfo().frames >= 1, undefined, { timeout: 30_000 });
}

/** Life 1 by the dev quick-start, staged at the pool's edge on Day 15's clear night with these clues. */
async function stageAtPool(page: Page, clues: readonly string[]): Promise<void> {
  const ok = await page.evaluate(
    ([c, slot, at]) => {
      const h = window.__BOJS__!;
      h.newRun!();
      return [h.grantClues!(c).ok, h.setWeather!(15, 'clear').ok, h.setSlot!(slot).ok, h.teleport!('zone.mountain_gate', at.x, at.y).ok];
    },
    [clues, NIGHT_15, BESIDE_POOL] as const,
  );
  expect(ok).toEqual([true, true, true, true]);
  await page.getByTestId('enter-sect').click();
  await expect(page.getByTestId('zone-label')).toHaveText('Mountain Gate');
  await expect(page.getByTestId('slot-label')).toHaveText('Day 15 · Night');
}

/**
 * Walks east onto the pool's tile: the Qiyu is found. The toast shows on the
 * keypress itself and lives 3.6 s of wall time, so it is checked first: the
 * rAF-polled state check waits out the step's redraws, which under SwiftShader
 * at 2× take over a second each.
 */
async function findPool(page: Page): Promise<void> {
  await page.keyboard.press('d');
  await expect(page.getByTestId('toast')).toContainText('The moon lies in the water');
  await page.waitForFunction(() => window.__BOJS__!.state()?.world.qiyu['qiyu.drowned_moon'] === 'triggered');
  await expect(page.getByTestId('qiyu-prompt')).toBeVisible();
}

test.describe('M7 samsara', () => {
  test('two lives: the Glimpse ends life 1 → the Wheel → life 2 begins on the Frost Root it unlocked', async ({ page }) => {
    const errors: string[] = [];
    await freshProfile(page, errors);
    const before = await page.evaluate(() => window.__BOJS__!.meta());
    expect(before.totalRuns).toBe(0);
    expect(before.unlockedRoots).not.toContain('root.variant_ice');

    // Life 1: find the pool, then walk away from the life.
    await stageAtPool(page, ['clue.sweepers_lament', 'clue.yue_ballad']);
    await findPool(page);
    await page.evaluate(() => window.__BOJS__!.dispatch({ type: 'abandon_run' }));

    // The conclusion: meta persisted, the ended run's save gone.
    await expect(page.getByTestId('hud-wheel')).toBeVisible();
    const stored = await page.evaluate((keys) => [localStorage.getItem(keys.run), localStorage.getItem(keys.meta)], STORAGE_KEYS);
    expect(stored[0]).toBeNull();
    expect(JSON.parse(stored[1]!)).toMatchObject({ totalRuns: 1, echoes: ['echo.drowned_moon_glimpse'], unlockedRoots: ['root.variant_ice'] });

    // The Wheel: the epitaph, the woken echo, its star lit and the rest silhouettes.
    await page.getByTestId('hud-wheel').click();
    expect(await page.evaluate(() => window.__BOJS__!.scene())).toBe('wheel');
    await expect(page.getByTestId('wheel')).toHaveAttribute('data-lives', '1');
    await expect(page.getByTestId('last-life')).toContainText('Here lies Lin Yue, who set down the broom and walked away. Day 15, Night.');
    await expect(page.getByTestId('woke-echo.drowned_moon_glimpse')).toHaveAttribute('data-fresh', '1');
    await expect(page.getByTestId('echo-star-echo.drowned_moon_glimpse')).toHaveAttribute('data-earned', '1');
    await expect(page.locator('[data-testid^="echo-star-"][data-earned="0"]')).toHaveCount(11);
    await expect(page.getByTestId('echo-plate')).toContainText('Spirit Root: Frost Root');
    await shot(page, 'wheel-life-1');

    // Life 2: creation offers the Frost Root (sealed for a first life), and the run starts on it.
    await page.getByTestId('wheel-begin').click();
    const creation = page.getByTestId('creation');
    await expect(creation).toHaveAttribute('data-step', 'origin');
    await page.getByTestId('creation-next').click();
    await expect(creation).toHaveAttribute('data-step', 'root');
    const frost = page.getByTestId('root-root.variant_ice');
    await expect(frost).not.toHaveAttribute('aria-disabled');
    await frost.click();
    await expect(frost).toHaveAttribute('aria-pressed', 'true');
    await shot(page, 'life-2-root');
    for (const step of ['attributes', 'traits', 'echoes', 'name'] as const) {
      await page.getByTestId('creation-next').click();
      await expect(creation).toHaveAttribute('data-step', step);
    }
    await page.getByTestId('creation-name').fill('Lin Yue');
    await page.getByTestId('creation-next').click();
    await expect(creation).toHaveAttribute('data-step', 'confirm');
    await page.getByTestId('creation-begin').click();
    await page.waitForFunction(() => window.__BOJS__!.state() !== null && window.__BOJS__!.scene() === 'diorama');

    const life2 = await page.evaluate(() => ({ s: window.__BOJS__!.state()!, capsule: window.__BOJS__!.capsule() }));
    expect(life2.s.character.root.def).toBe('root.variant_ice');
    expect(life2.s.calendar.slot).toBe(0);
    expect(life2.s.world.qiyu).toEqual({});
    // The repro capsule carries the profile the run was built from.
    expect(life2.capsule?.meta?.totalRuns).toBe(1);
    expect(errors).toEqual([]);
  });

  test('the Drowned Moon: Night 15, clear, clues → the pool → mirrored strokes → the Altar → the Scabbard', async ({ page }) => {
    // The trial is stepped tick by tick (about 1,500 round trips), then a second life is made.
    test.setTimeout(150_000);
    const errors: string[] = [];
    await freshProfile(page, errors);
    await stageAtPool(page, ['clue.sweepers_lament', 'clue.stele_rubbing', 'clue.yue_ballad']);
    await findPool(page);

    // The pool at night: the drowned moon on the water, within the draw budget.
    await page.waitForFunction(() => window.__BOJS__!.renderInfo().frames >= 3);
    const render = await page.evaluate(() => window.__BOJS__!.renderInfo());
    expect(render.calls).toBeLessThanOrEqual(DRAW_BUDGET.calls);
    expect(render.triangles).toBeLessThanOrEqual(DRAW_BUDGET.triangles);
    await shot(page, 'pool-found');

    // Kneel: the Night is spent on the trial.
    await page.getByTestId('qiyu-kneel').click();
    const overlay = page.getByTestId('minigame');
    await expect(overlay).toHaveAttribute('data-kind', 'inheritance_trial');
    await expect(overlay).toHaveAttribute('data-phase', 'ready');
    await page.getByTestId('minigame-begin').click();
    await expect(overlay).toHaveAttribute('data-phase', 'play');
    await expect(page.getByTestId('trial-preview')).toHaveAttribute('data-ballad', 'true');

    // Answer every stroke as the water writes it, through the keyboard.
    let pressed = 0;
    let shotMid = false;
    for (let i = 0; i < 6000; i++) {
      const probe = await page.evaluate(() => window.__BOJS__!.minigame());
      if (!probe || probe.done) break;
      const v = probe.view?.kind === 'inheritance_trial' ? probe.view : null;
      if (v && v.phase === 'answer' && v.current && v.entered < v.current.length && v.phaseTick >= 2 + v.entered * 2) {
        await page.keyboard.press(ARROW[mirror(v.current[v.entered]!)]);
        pressed += 1;
      }
      if (v && !shotMid && v.stroke === 4 && v.phase === 'answer' && v.entered === 1) {
        await shot(page, 'trial-double');
        shotMid = true;
      }
      await page.evaluate(() => window.__BOJS__!.minigameAdvance!(1));
    }
    expect(pressed).toBe(4 + 3 * 2);
    await expect(page.getByTestId('minigame-result')).toBeVisible();
    const outcome = (await page.evaluate(() => window.__BOJS__!.minigame()))?.outcome;
    expect(outcome?.grade).toBe('S');
    await shot(page, 'trial-result');
    await page.getByTestId('minigame-continue').click();

    // The Altar: three gifts; take the Scabbard.
    const altar = page.getByTestId('altar');
    await expect(altar).toBeVisible();
    await expect(page.locator('[data-testid^="altar-gift-"]')).toHaveCount(3);
    await expect(page.getByTestId('altar-gift-0')).toContainText('Drowned Moon Canon');
    await expect(page.getByTestId('altar-gift-1')).toContainText('Moon-Drinking Scabbard');
    await expect(page.getByTestId('altar-gift-2')).toContainText('Reflected Moon Counter');
    await shot(page, 'altar');
    await page.getByTestId('altar-gift-1').click();
    await expect(altar).toHaveCount(0);

    const s = await page.evaluate(() => window.__BOJS__!.state()!);
    expect(s.world.qiyu['qiyu.drowned_moon']).toBe('succeeded');
    expect(s.pending).toBeNull();
    expect(s.calendar.slot).toBe(NIGHT_15 + 1);
    const scabbard = s.inventory.items.find((i) => i.def === 'item.relic_moon_drinking_scabbard');
    expect(scabbard).toBeDefined();
    expect(s.character.loadout.relics).toContain(scabbard!.id);

    // The heir's life ends: two stars lit, and the epitaph remembers the pool.
    await page.evaluate(() => window.__BOJS__!.dispatch({ type: 'abandon_run' }));
    await page.getByTestId('hud-wheel').click();
    await expect(page.getByTestId('last-life')).toContainText('Here lies Lin Yue, heir of the drowned moon, who set down the broom and walked away. Day 16, Dawn.');
    await expect(page.locator('[data-testid^="echo-star-"][data-earned="1"]')).toHaveCount(2);
    await page.getByTestId('echo-star-echo.moon_inheritor').hover();
    await expect(page.getByTestId('echo-plate')).toContainText('Burden 2 when carried');
    await shot(page, 'wheel-heir');

    // Creation Step 5: carry Moon Inheritor; the readout prices it (burden 2 → Heart Demon 1).
    await page.getByTestId('wheel-begin').click();
    const creation = page.getByTestId('creation');
    await page.getByTestId('creation-next').click();
    await page.getByTestId('root-root.variant_ice').click();
    for (const step of ['attributes', 'traits', 'echoes'] as const) {
      await page.getByTestId('creation-next').click();
      await expect(creation).toHaveAttribute('data-step', step);
    }
    const readout = page.getByTestId('echo-burden');
    await expect(readout).toHaveAttribute('data-heart-demon', '0');
    await page.getByTestId('echo-echo.moon_inheritor').click();
    await expect(page.getByTestId('echo-echo.moon_inheritor')).toHaveAttribute('aria-pressed', 'true');
    await expect(readout).toHaveAttribute('data-burden', '2');
    await expect(readout).toHaveAttribute('data-heart-demon', '1');
    await expect(readout).toContainText('Heart Demon starts at 1');
    await shot(page, 'creation-echoes');
    await page.getByTestId('creation-next').click();
    await page.getByTestId('creation-name').fill('Lin Yue');
    await page.getByTestId('creation-next').click();
    await expect(page.getByTestId('creation-problems')).toHaveCount(0);
    await page.getByTestId('creation-begin').click();
    await page.waitForFunction(() => window.__BOJS__!.state() !== null && window.__BOJS__!.scene() === 'diorama');

    // The memory takes effect: every clue known from Day 1, and the heart already heavier.
    const heir = await page.evaluate(() => window.__BOJS__!.state()!);
    expect([...heir.world.clues].sort()).toEqual(['clue.pavilion_marginalia', 'clue.silver_scale', 'clue.stele_rubbing', 'clue.sweepers_lament', 'clue.yue_ballad']);
    expect(heir.character.afflictions.heartDemon).toBe(1);
    expect(errors).toEqual([]);
  });

  test('arena.moon_pool: the giant drowned moon lies on the pool, within the draw budget', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    // No encounter is staged there yet (the guardian is optional, docs/02 §4): the dev `?arena=` override shows it.
    await page.goto(`/?seed=jade-0001&freeze=1&mute=1&scene=battle-test&enc=enc.spar_zhao&arena=arena.moon_pool&slot=${NIGHT_15}&shot=establishing`);
    await page.waitForFunction(() => window.__BOJS__?.ready() === true && window.__BOJS__.battle() !== null && window.__BOJS__.renderInfo().frames >= 1, undefined, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('diorama')).toHaveAttribute('data-stage', 'battle');
    const render = await page.evaluate(() => window.__BOJS__!.renderInfo());
    expect(render.calls).toBeLessThanOrEqual(DRAW_BUDGET.calls);
    expect(render.triangles).toBeLessThanOrEqual(DRAW_BUDGET.triangles);
    await shot(page, 'arena-moon-pool');
    expect(errors).toEqual([]);
  });
});
