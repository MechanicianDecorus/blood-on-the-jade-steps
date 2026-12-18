/**
 * M3 browser gate (docs/08 M3): the battle stage in a real browser, checked
 * with the debug hook and pixel statistics, never screenshot diffs.
 *
 *  - each of the three arenas boots from `?scene=battle-test&enc=…&freeze=1`
 *    into the command phase with the HUD, the turn order and telegraph
 *    banners up, inside the draw budget (≤ 150 calls, ≤ 120k triangles);
 *  - enemies stand on the left: taking them off the stage changes pixels only
 *    left of centre, inside their sprite quads, and only partly (alpha-cut
 *    sprites, not opaque cards); the hero changes pixels on the right;
 *  - the counter shot frames the duellists closer than the command shot;
 *  - live: a stance shift and a strike advance the battle, blows pop numbers,
 *    and a hovered command previews the turn order;
 *  - human-review screenshots (deviceScaleFactor 2) of every arena in the
 *    command phase and of the counter shot land in `artifacts/battle/`.
 */
import { expect, test, type Page } from '@playwright/test';

const ARENAS = [
  { enc: 'enc.spar_zhao', arena: 'arena.stone_ring' },
  { enc: 'enc.foothill_ambush', arena: 'arena.forest_clearing' },
  { enc: 'enc.alley_shakedown', arena: 'arena.back_alley' },
] as const;

async function openBattle(page: Page, enc: string, extra = 'freeze=1'): Promise<void> {
  await page.goto(`/?seed=jade-0001&scene=battle-test&enc=${enc}&${extra}`);
  await page.waitForFunction(
    () =>
      window.__BOJS__?.ready() === true &&
      window.__BOJS__.battle() !== null &&
      document.querySelector('[data-stage="battle"]') !== null &&
      window.__BOJS__.renderInfo().frames >= 1 &&
      window.__BOJS__.fighters().length > 0,
    undefined,
    { timeout: 30_000 },
  );
}

const frames = (page: Page): Promise<number> => page.evaluate(() => window.__BOJS__!.renderInfo().frames);

async function frameAfter(page: Page, seen: number): Promise<void> {
  await page.waitForFunction((n) => window.__BOJS__!.renderInfo().frames > n, seen, { timeout: 20_000 });
}

/** The canvas as page-pixel luma rows (the canvas is drawn at its CSS size). */
async function canvasLuma(page: Page): Promise<{ width: number; height: number; luma: number[] }> {
  return page.evaluate(() => {
    const gl = document.querySelector('canvas')!;
    const r = gl.getBoundingClientRect();
    const c = document.createElement('canvas');
    c.width = Math.round(r.width);
    c.height = Math.round(r.height);
    const ctx = c.getContext('2d')!;
    ctx.drawImage(gl, 0, 0, c.width, c.height);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    const luma: number[] = [];
    for (let i = 0; i < data.length; i += 4) luma.push(0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!);
    return { width: c.width, height: c.height, luma };
  });
}

/** Pixels that change by more than 10 luma when `ids` leave the stage. */
async function diffWithout(page: Page, ids: readonly string[]) {
  const before = await canvasLuma(page);
  const seen = await frames(page);
  await page.evaluate((list) => window.__BOJS__!.hideFighters!(list), ids);
  await frameAfter(page, seen);
  const after = await canvasLuma(page);
  const back = await frames(page);
  await page.evaluate(() => window.__BOJS__!.hideFighters!([]));
  await frameAfter(page, back);
  const changed: { x: number; y: number }[] = [];
  for (let i = 0; i < before.luma.length; i++) {
    if (Math.abs((before.luma[i] ?? 0) - (after.luma[i] ?? 0)) > 10) changed.push({ x: i % before.width, y: Math.floor(i / before.width) });
  }
  return { width: before.width, height: before.height, changed };
}

test.describe('M3 battle', () => {
  for (const { enc, arena } of ARENAS) {
    test(`${arena} boots into the command phase within the draw budget`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openBattle(page, enc);
      const battle = await page.evaluate(() => window.__BOJS__!.battle()!);
      expect(battle.arena).toBe(arena);
      expect(battle.phase).toBe('awaiting_command');
      expect(battle.player?.myTurn).toBe(true);
      await expect(page.getByTestId('battle-hud')).toBeVisible();
      await expect(page.getByTestId('command-panel')).toHaveAttribute('data-my-turn', '1');
      await expect(page.getByTestId('timeline').locator('[data-id]').first()).toBeVisible();
      await expect(page.getByTestId('ink-wash')).toHaveAttribute('data-active', '0');
      // Every living combatant has a plate; every telegraph shows its class banner.
      const living = battle.combatants.filter((c) => !c.defeated);
      await expect(page.locator('[data-plate]')).toHaveCount(living.length);
      for (const c of living.filter((x) => x.telegraph)) {
        await expect(page.locator(`[data-banner="${c.id}"]`)).toHaveAttribute('data-class', c.telegraph!.class);
      }
      const info = await page.evaluate(() => window.__BOJS__!.renderInfo());
      expect(info.calls).toBeGreaterThan(0);
      expect(info.calls).toBeLessThanOrEqual(150);
      expect(info.triangles).toBeLessThanOrEqual(120_000);
      expect(errors).toEqual([]);
    });
  }

  test('enemies stand left as alpha-cut sprites; the hero stands right', async ({ page }) => {
    for (const { enc } of ARENAS) {
      await openBattle(page, enc);
      const boxes = await page.evaluate(() => window.__BOJS__!.fighters());
      const battle = await page.evaluate(() => window.__BOJS__!.battle()!);
      const enemies = boxes.filter((b) => b.side === 'enemies');
      const hero = boxes.find((b) => b.id === battle.combatants.find((c) => c.kind === 'protagonist')!.id)!;
      expect(enemies.length).toBe(battle.combatants.filter((c) => c.side === 'enemies').length);

      const foes = await diffWithout(
        page,
        enemies.map((b) => b.id),
      );
      const mid = foes.width / 2;
      expect(foes.changed.length, enc).toBeGreaterThan(400);
      const leftShare = foes.changed.filter((p) => p.x < mid).length / foes.changed.length;
      expect(leftShare, enc).toBeGreaterThan(0.95);
      for (const b of enemies) {
        const inBox = foes.changed.filter((p) => p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom).length;
        const area = Math.max(1, (b.right - b.left) * (b.bottom - b.top));
        // Some of the quad, never all of it: transparent texels are cut away.
        expect(inBox / area, `${enc} ${b.id}`).toBeGreaterThan(0.08);
        expect(inBox / area, `${enc} ${b.id}`).toBeLessThan(0.85);
      }

      const me = await diffWithout(page, [hero.id]);
      expect(me.changed.length, enc).toBeGreaterThan(200);
      expect(me.changed.filter((p) => p.x >= mid).length / me.changed.length, enc).toBeGreaterThan(0.95);
    }
  });

  test('the counter shot frames the duel closer than the command shot', async ({ page }) => {
    await openBattle(page, 'enc.spar_zhao');
    const height = async () => {
      const boxes = await page.evaluate(() => window.__BOJS__!.fighters());
      const foe = boxes.find((b) => b.side === 'enemies')!;
      return foe.bottom - foe.top;
    };
    const command = await height();
    const seen = await frames(page);
    await page.evaluate(() => window.__BOJS__!.battleShot!('counter'));
    await frameAfter(page, seen);
    expect(await height()).toBeGreaterThan(command * 1.3);
  });

  test('live: a stance shift and a strike advance the battle and pop numbers', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await openBattle(page, 'enc.spar_zhao', 'mute=1');
    // Let the opening establishing shot hand over to the command shot.
    await page.waitForTimeout(1800);
    const start = await page.evaluate(() => ({ seq: window.__BOJS__!.eventSeq(), turn: window.__BOJS__!.battle()!.turn }));

    // Hovering a command previews where the disciple would fall in the turn order.
    await page.getByTestId('wait').hover();
    await expect(page.getByTestId('timeline')).toHaveAttribute('data-preview', 'wait');
    await page.mouse.move(5, 5);

    const held = await page.evaluate(() => window.__BOJS__!.battle()!.player!.stance);
    const next = (['sword', 'guard', 'evade', 'disrupt'] as const).find((s) => s !== held)!;
    await page.getByTestId(`stance-${next}`).click();
    await expect.poll(() => page.evaluate(() => window.__BOJS__!.battle()?.player?.stance ?? null)).toBe(next);

    await expect(page.getByTestId('basic-attack')).toBeEnabled({ timeout: 10_000 });
    await page.getByTestId('basic-attack').click();
    await expect.poll(() => page.locator('[data-pop]').count(), { timeout: 5_000 }).toBeGreaterThan(0);
    const after = await page.evaluate(() => ({ seq: window.__BOJS__!.eventSeq(), battle: window.__BOJS__!.battle() }));
    expect(after.seq).toBeGreaterThan(start.seq);
    if (after.battle) expect(after.battle.turn).toBeGreaterThan(start.turn);
    await expect(page.getByTestId('battle-log')).toContainText('Lin Yue');
    expect(errors).toEqual([]);
  });
});

test.describe('M3 battle screenshots', () => {
  test.use({ deviceScaleFactor: 2 });

  for (const { enc, arena } of ARENAS) {
    test(`${arena} command phase`, async ({ page }) => {
      await openBattle(page, enc);
      await page.screenshot({ path: `artifacts/battle/${arena.replace('arena.', '')}.png` });
    });
  }

  test('counter shot', async ({ page }) => {
    await openBattle(page, 'enc.spar_zhao', 'freeze=1&shot=counter');
    await page.screenshot({ path: 'artifacts/battle/counter.png' });
  });
});
