/**
 * M5 browser gate (docs/08 M5): the living sect in a real browser.
 *
 *  - all eight zones render within the draw budget (≤ 150 calls, ≤ 120k
 *    triangles), morning and night, with folk standing at their posts;
 *  - folk wear name tags with their `doing` line, and an ear glyph exactly
 *    where an eavesdrop is open; an eavesdrop through the NPC card is heard;
 *  - a Black Market purchase, a closer look and Auntie Rong's appraisal: the
 *    verdict the UI shows is the one core says was TOLD (never the outcome),
 *    and no unrevealed flaw's tell reaches the page (the Perception Firewall);
 *  - screenshots of every zone at deviceScaleFactor 2 for review (artifacts/sect).
 */
import { expect, test, type Page } from '@playwright/test';

const SHOTS = [
  { zone: 'zone.bamboo_dormitories', at: '12,8', slot: 3 },
  { zone: 'zone.outer_courtyard', at: '14,10', slot: 0 },
  { zone: 'zone.martial_grounds', at: '10,9', slot: 1 },
  { zone: 'zone.herb_garden', at: '10,10', slot: 2 },
  { zone: 'zone.scripture_pavilion', at: '16,8', slot: 1 },
  { zone: 'zone.contribution_hall', at: '14,8', slot: 1 },
  { zone: 'zone.black_market', at: '16,10', slot: 3 },
  { zone: 'zone.mountain_gate', at: '13,15', slot: 0 },
] as const;

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?seed=jade-0001&freeze=1&mute=1&scene=diorama&${query}`);
  await page.waitForFunction(() => window.__BOJS__?.ready() === true && window.__BOJS__.renderInfo().frames >= 1, undefined, {
    timeout: 30_000,
  });
}

async function canvasStd(page: Page): Promise<number> {
  return page.evaluate(() => {
    const gl = document.querySelector('canvas')!;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(gl, 0, 0, 64, 64);
    const { data } = ctx.getImageData(0, 0, 64, 64);
    const l: number[] = [];
    for (let i = 0; i < data.length; i += 4) l.push(0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!);
    const mean = l.reduce((s, v) => s + v, 0) / l.length;
    return Math.sqrt(l.reduce((s, v) => s + (v - mean) ** 2, 0) / l.length);
  });
}

test.describe('M5 the living sect', () => {
  test('all eight zones render within the draw budget, morning and night', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let folkSeen = 0;
    const budget: string[] = [];
    for (const { zone, at } of SHOTS) {
      for (const slot of [1, 3]) {
        await open(page, `zone=${zone}&at=${at}&slot=${slot}`);
        const { info, here, folk } = await page.evaluate(() => ({
          info: window.__BOJS__!.renderInfo(),
          here: window.__BOJS__!.state()!.world.location.zone,
          folk: window.__BOJS__!.sect().folk.length,
        }));
        expect(here).toBe(zone);
        expect(info.calls, `${zone} slot ${slot} calls`).toBeLessThanOrEqual(150);
        expect(info.calls).toBeGreaterThan(10);
        expect(info.triangles, `${zone} slot ${slot} triangles`).toBeLessThanOrEqual(120_000);
        expect(await canvasStd(page), `${zone} slot ${slot} is not blank`).toBeGreaterThan(3);
        folkSeen += folk;
        budget.push(`${zone.slice(5)}@${slot}: ${info.calls} calls, ${info.triangles} tris, ${folk} folk`);
      }
    }
    console.info(`[sect budget] ${budget.join(' | ')}`);
    expect(folkSeen, 'folk stand somewhere in the sect').toBeGreaterThan(8);
    expect(errors).toEqual([]);
  });

  test('folk wear name tags, doing lines and ear glyphs where an eavesdrop is open', async ({ page }) => {
    await open(page, 'zone=zone.black_market&at=20,6&slot=3');
    const folk = await page.evaluate(() => window.__BOJS__!.sect().folk);
    expect(folk.map((f) => f.id).sort()).toEqual(['npc.auntie_rong', 'npc.lame_feng', 'npc.steward_pang']);
    for (const f of folk) {
      const tag = page.locator(`div[data-label="${f.id}"]:not([data-ear])`);
      await expect(tag).toHaveCount(1);
      await expect(tag).toContainText(f.name);
      await expect(tag).toContainText(f.doing);
      await expect(page.locator(`div[data-label="${f.id}"][data-ear]`)).toHaveCount(f.eavesdrop ? 1 : 0);
    }
    // Pang drinks alone two tiles away: open his card by his tag and listen in.
    await page.locator('div[data-label="npc.steward_pang"]:not([data-ear])').click({ force: true });
    await expect(page.getByTestId('npc-card')).toHaveAttribute('data-npc', 'npc.steward_pang');
    await page.getByTestId('eavesdrop').click();
    const heard = await page.evaluate(() => window.__BOJS__!.events().findLast((e) => e.event.type === 'eavesdropped')?.event);
    expect(heard).toBeDefined();
    await expect(page.getByTestId('npc-said')).toBeVisible();
    expect(await page.evaluate(() => window.__BOJS__!.sect().panel)).toEqual({ kind: 'npc', npc: 'npc.steward_pang' });
  });

  test('a Black Market purchase, a closer look and an appraisal: the told verdict, no leak', async ({ page }) => {
    await open(page, 'zone=zone.black_market&at=12,9&slot=3');
    // Examining Lame Feng's stalls opens his trade modal.
    await page.locator('div[data-label="obj.bm_stalls"]').click({ force: true });
    const modal = page.getByTestId('trade-modal');
    await expect(modal).toHaveAttribute('data-npc', 'npc.lame_feng');
    const before = await page.evaluate(() => window.__BOJS__!.state()!.inventory);
    await page.getByTestId('look-ware').first().click();
    await expect(page.getByTestId('trade-said')).toBeVisible();
    await page.getByTestId('buy-ware').first().click();
    const after = await page.evaluate(() => window.__BOJS__!.state()!.inventory);
    expect(after.items.length).toBe(before.items.length + 1);
    expect(after.spiritStones).toBeLessThan(before.spiritStones);
    const bought = after.items.at(-1)!.id;

    // Auntie Rong appraises it at her table.
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__BOJS__!.teleport!('zone.black_market', 21, 12));
    // Labels follow the camera on the next frame: wait for Rong's tag to come on screen.
    const rong = page.locator('div[data-label="npc.auntie_rong"]:not([data-ear])');
    await expect(rong).toBeInViewport();
    await rong.click({ force: true });
    await page.getByTestId('open-appraise').click();
    await expect(modal).toHaveAttribute('data-tab', 'appraise');
    await page.locator(`[data-item="${bought}"] [data-testid="appraise-stones"]`).click();
    const shown = await page.locator(`[data-item="${bought}"] [data-verdict]`).getAttribute('data-verdict');
    const truth = await page.evaluate((id) => {
      const item = window.__BOJS__!.rawRun!()!.inventory.items.find((i) => i.id === id)!;
      const last = item.appraisals.at(-1)!;
      const revealed = new Set(item.appraisals.flatMap((a) => a.revealed));
      return { by: last.by, told: last.verdict, hidden: item.flaws.filter((f) => !revealed.has(f.kind)).flatMap((f) => [f.tell, f.kind]) };
    }, bought);
    expect(truth.by).toBe('npc.auntie_rong');
    const VIEW = { genuine: 'appears_genuine', suspicious: 'suspicious', flawed: 'flawed' } as const;
    expect(shown).toBe(VIEW[truth.told]);
    const text = await page.evaluate(() => document.body.innerText);
    for (const secret of truth.hidden) expect(text).not.toContain(secret);
    // The perceived state carries no hidden key either.
    const perceived = JSON.stringify(await page.evaluate(() => window.__BOJS__!.state()));
    for (const key of ['"flaws"', '"outcome"', '"falsifiedMerit"', '"bribes"', '"sabotage"']) expect(perceived).not.toContain(key);
  });
});

test.describe('M5 sect screenshots', () => {
  test.use({ deviceScaleFactor: 2 });
  for (const { zone, at, slot } of SHOTS) {
    test(`${zone} with its folk`, async ({ page }) => {
      await open(page, `zone=${zone}&at=${at}&slot=${slot}`);
      await page.screenshot({ path: `artifacts/sect/${zone.replace('zone.', '')}.png` });
    });
  }
});
