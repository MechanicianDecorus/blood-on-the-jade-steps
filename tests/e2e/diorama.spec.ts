/**
 * M2 browser gate (docs/08 M2): the HD-2D diorama in a real browser, checked
 * with pixel statistics and the debug hook, never screenshot diffs.
 *
 *  - night (slot 3) renders darker than morning (slot 1) in both zones;
 *  - sun shadows fall away from the sun: in the afternoon the dorm floor in the
 *    lee of the west wall is darker than the open floor beside it, and in the
 *    morning (sun from the south-east) the same strip is not;
 *  - the draw budget holds in both zones (≤ 150 calls, ≤ 120k triangles);
 *  - walking north across the dormitory exit enters the courtyard and renders;
 *  - E examines (toast with the ⧗ seal), a label click examines;
 *  - audio unlocks on the first gesture without throwing.
 */
import { expect, test, type Page } from '@playwright/test';

const DORM = 'zone.bamboo_dormitories';
const COURT = 'zone.outer_courtyard';

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?seed=jade-0001&freeze=1&${query}`);
  await page.waitForFunction(() => window.__BOJS__?.ready() === true && window.__BOJS__.renderInfo().frames >= 1, undefined, {
    timeout: 30_000,
  });
}

const frames = (page: Page): Promise<number> => page.evaluate(() => window.__BOJS__!.renderInfo().frames);

/** Waits until a frame newer than `seen` has rendered (on-demand rendering under freeze). */
async function frameAfter(page: Page, seen: number): Promise<void> {
  await page.waitForFunction((n) => window.__BOJS__!.renderInfo().frames > n, seen, { timeout: 20_000 });
}

/** Mean and spread of the canvas luma (64×64 downsample). */
async function canvasLuma(page: Page): Promise<{ mean: number; std: number }> {
  return page.evaluate(() => {
    const gl = document.querySelector('canvas');
    if (!gl) throw new Error('no canvas');
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(gl, 0, 0, 64, 64);
    const { data } = ctx.getImageData(0, 0, 64, 64);
    const l: number[] = [];
    for (let i = 0; i < data.length; i += 4) l.push(0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!);
    const mean = l.reduce((s, v) => s + v, 0) / l.length;
    return { mean, std: Math.sqrt(l.reduce((s, v) => s + (v - mean) ** 2, 0) / l.length) };
  });
}

/** Mean luma of a 7×7 patch at each tile's walking surface, averaged over the tiles. */
async function tilesLuma(page: Page, tiles: readonly (readonly [number, number])[]): Promise<number> {
  return page.evaluate((list) => {
    const gl = document.querySelector('canvas')!;
    const c = document.createElement('canvas');
    c.width = gl.width;
    c.height = gl.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(gl, 0, 0);
    const rect = gl.getBoundingClientRect();
    const k = gl.width / rect.width;
    let sum = 0;
    for (const [x, y] of list) {
      const p = window.__BOJS__!.projectTile(x, y);
      if (!p) throw new Error(`tile ${x},${y} is off screen`);
      const d = ctx.getImageData(Math.round((p.x - rect.left) * k) - 3, Math.round((p.y - rect.top) * k) - 3, 7, 7).data;
      let s = 0;
      for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
      sum += s / 49;
    }
    return sum / list.length;
  }, tiles);
}

test.describe('M2 diorama', () => {
  test('night renders darker than morning in both zones', async ({ page }) => {
    for (const zone of [DORM, COURT]) {
      await open(page, `scene=diorama&zone=${zone}&slot=1`);
      const morning = await canvasLuma(page);
      await open(page, `scene=diorama&zone=${zone}&slot=3`);
      const night = await canvasLuma(page);
      expect(night.mean, `${zone} night vs morning`).toBeLessThan(morning.mean * 0.75);
      expect(night.std, `${zone} night still shows something`).toBeGreaterThan(4);
    }
  });

  test('sun shadows fall away from the sun', async ({ page }) => {
    // The dorm's west room, seen through the cutaway from the spawn (5, 5).
    // The props, the player and the partial-shadow column x = 5 are left out.
    const lee: [number, number][] = [[4, 2], [3, 3], [4, 3], [3, 4], [3, 5], [4, 5]];
    const open_: [number, number][] = [[6, 2], [7, 2], [6, 3], [7, 3], [6, 4], [7, 4]];
    await open(page, `scene=diorama&zone=${DORM}&slot=2`); // afternoon: sun from the west-south-west
    const afternoon = (await tilesLuma(page, lee)) / (await tilesLuma(page, open_));
    await open(page, `scene=diorama&zone=${DORM}&slot=1`); // morning: sun from the south-east
    const morning = (await tilesLuma(page, lee)) / (await tilesLuma(page, open_));
    expect(afternoon, 'afternoon: the floor in the west wall’s lee is darker').toBeLessThan(0.8);
    expect(morning, 'morning: the same strip is lit').toBeGreaterThan(0.85);
  });

  test('the draw budget holds in both zones', async ({ page }) => {
    for (const zone of [DORM, COURT]) {
      for (const extra of ['slot=1', 'slot=3&weather=thunderstorm', 'slot=1&weather=mist']) {
        await open(page, `scene=diorama&zone=${zone}&${extra}`);
        const info = await page.evaluate(() => window.__BOJS__!.renderInfo());
        expect(info.calls, `${zone} ${extra} calls`).toBeLessThanOrEqual(150);
        expect(info.calls).toBeGreaterThan(10);
        expect(info.triangles, `${zone} ${extra} triangles`).toBeLessThanOrEqual(120_000);
      }
    }
  });

  test('walking north across the dormitory exit enters the courtyard', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, `scene=diorama&zone=${DORM}&at=22,1`);
    await expect(page.getByTestId('zone-label')).toHaveText('Bamboo Dormitories');
    const before = await frames(page);
    await page.keyboard.down('ArrowUp');
    await page.keyboard.up('ArrowUp');
    await expect(page.getByTestId('zone-label')).toHaveText('Outer Courtyard');
    const loc = await page.evaluate(() => window.__BOJS__!.state()!.world.location);
    expect(loc).toEqual({ zone: COURT, tile: { x: 5, y: 18 }, facing: 'n' });
    const kinds = (await page.evaluate(() => window.__BOJS__!.events())).map((e) => e.event.type);
    expect(kinds.slice(-2)).toEqual(['zone_entered', 'moved']);
    await frameAfter(page, before);
    const luma = await canvasLuma(page);
    expect(luma.std).toBeGreaterThan(4);
    expect(luma.mean).toBeGreaterThan(8);
    // A plain step inside the courtyard moves one tile and keeps the slot.
    await page.keyboard.press('KeyW');
    await expect.poll(() => page.evaluate(() => window.__BOJS__!.state()!.world.location.tile)).toEqual({ x: 5, y: 17 });
    expect(await page.evaluate(() => window.__BOJS__!.state()!.calendar.slot)).toBe(0);
    expect(errors).toEqual([]);
  });

  test('E examines the nearest thing and a label click examines too', async ({ page }) => {
    await open(page, `scene=diorama&zone=${DORM}`);
    await page.keyboard.press('e');
    const toast = page.getByTestId('toast');
    await expect(toast).toContainText('Your Meditation Mat');
    await expect(toast).toContainText('⧗');
    const examined = await page.evaluate(() => window.__BOJS__!.events().at(-1)?.event);
    expect(examined).toMatchObject({ type: 'examined', target: 'obj.dorm_meditation_mat', consumesSlot: true });
    // The bedroll is two tiles away: its ink label shows by proximity and is clickable.
    const label = page.locator('[data-label="obj.dorm_bedroll"]');
    await expect(label).toHaveAttribute('data-state', 'near');
    await label.click();
    await expect(toast).toContainText('Your Bedroll');
    expect(await page.evaluate(() => window.__BOJS__!.state()!.calendar.slot)).toBe(0);
  });

  test('audio unlocks on the first gesture without throwing', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Since M6 "Enter the Sect" opens creation when no run is live; with the
    // quick-start run it resumes, and that first click is the gesture.
    await open(page, 'run=new');
    expect(await page.evaluate(() => window.__BOJS__!.audio().state)).toBe('locked');
    await page.getByRole('button', { name: 'Return to the Sect' }).click();
    await expect.poll(() => page.evaluate(() => window.__BOJS__!.scene())).toBe('diorama');
    await expect.poll(() => page.evaluate(() => window.__BOJS__!.audio().state)).toBe('running');
    // Browser checks run muted; the slot gong and its phrase still schedule voices.
    expect(await page.evaluate(() => window.__BOJS__!.audio().muted)).toBe(true);
    await page.getByTestId('advance-slot').click();
    await expect(page.getByTestId('slot-label')).toHaveText('Day 1 · Morning');
    await expect.poll(() => page.evaluate(() => window.__BOJS__!.audio().voices)).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
