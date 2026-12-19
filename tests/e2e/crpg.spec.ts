/**
 * M6 browser gate (docs/08 M6): the cRPG layer in a real browser.
 *
 *  - creation: Title → Origin → Spirit Root (+ picks) → Attributes → Traits →
 *    Echoes & Heirloom → Name & Seed → Confirm, into the Bamboo Dormitories,
 *    with `__BOJS__.state()` and the capsule matching every choice made;
 *  - talk → a checked choice → the quest moves → the journal shows it:
 *    Pill Master Ouyang (portrait, odds badge, a disabled choice's reason),
 *    then Auntie Rong at night (the scrutiny whisper, the [Alchemy NN%] check
 *    that passes or fails as core rolls it);
 *  - Day 30: Rest on Day 29 night opens the Dawn audit; the final hold is the
 *    Body Tempering screen retitled; the bracket's duel boots on the Jade
 *    Summit within the draw budget (≤ 150 calls); the verdict scroll ranks
 *    every candidate and seals three;
 *  - human-review screenshots at deviceScaleFactor 2 (artifacts/crpg): every
 *    creation step, both conversations, the journal tabs, each Assessment
 *    phase, the summit duel and the Black Market at night.
 * The Day 30 saves come from the cautious golden replay (assessmentSaves.ts).
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { createMeta } from '../../src/core/index.ts';
import { createRun } from '../../src/core/run/createRun.ts';
import { REPLAY_PROFILE } from '../../src/core/run/replay.ts';
import type { CreationChoices } from '../../src/core/schema/index.ts';
import { buildContentDB } from '../../src/data/index.ts';
import { assessmentSaves, RUN_KEY } from './assessmentSaves.ts';

const OUT = 'artifacts/crpg';
const DRAW_BUDGET = { calls: 150, triangles: 120_000 } as const;

test.use({ deviceScaleFactor: 2 });
test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

async function ready(page: Page, query: string): Promise<void> {
  await page.goto(`/?seed=jade-0001&freeze=1&mute=1${query}`);
  await page.waitForFunction(() => window.__BOJS__?.ready() === true && window.__BOJS__.renderInfo().frames >= 1, undefined, {
    timeout: 30_000,
  });
}

/** Loads a save the way a returning player would: it sits in storage, the page resumes it, "Return to the Sect". */
async function resume(page: Page, save: string): Promise<void> {
  await ready(page, '');
  await page.evaluate(([key, text]) => {
    localStorage.clear();
    localStorage.setItem(key!, text!);
  }, [RUN_KEY, save]);
  await page.reload();
  await page.waitForFunction(() => window.__BOJS__?.ready() === true && window.__BOJS__.state() !== null, undefined, { timeout: 30_000 });
  await expect(page.getByTestId('enter-sect')).toHaveText('Return to the Sect');
  await page.getByTestId('enter-sect').click();
}

const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` });

test.describe('M6 creation', () => {
  test('Title → seven steps → the Bamboo Dormitories, with the run built from every choice', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await ready(page, '');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.__BOJS__?.ready() === true, undefined, { timeout: 30_000 });
    await expect(page.getByTestId('enter-sect')).toHaveText('Enter the Sect');
    await page.getByTestId('enter-sect').click();
    const creation = page.getByTestId('creation');
    await expect(creation).toHaveAttribute('data-step', 'origin');
    expect(await page.evaluate(() => window.__BOJS__!.scene())).toBe('creation');

    // Origin: two are sealed, with the way to open them.
    await expect(page.locator('[data-testid^="origin-"]')).toHaveCount(6);
    const sealed = page.locator('[data-testid^="origin-"][aria-disabled]');
    await expect(sealed).toHaveCount(2);
    await expect(sealed.first()).toContainText('Sealed');
    await page.getByTestId('origin-origin.disgraced_duelist').click();
    await expect(page.getByTestId('standing-martial_hall')).toBeVisible();
    await shot(page, 'c1-origin');
    await page.getByTestId('creation-next').click();

    // Spirit Root: the dual root wants two elements.
    await expect(creation).toHaveAttribute('data-step', 'root');
    await page.getByTestId('element-fire').click();
    await page.getByTestId('element-metal').click();
    await shot(page, 'c2-root');
    await page.getByTestId('creation-next').click();

    // Attributes: ten points, and the live preview follows them.
    await expect(creation).toHaveAttribute('data-step', 'attributes');
    const hpBefore = await page.getByTestId('stat-max_hp').textContent();
    for (let i = 0; i < 4; i++) await page.getByTestId('attr-constitution-plus').click();
    for (let i = 0; i < 4; i++) await page.getByTestId('attr-agility-plus').click();
    for (let i = 0; i < 2; i++) await page.getByTestId('attr-willpower-plus').click();
    await expect(page.getByTestId('attribute-points')).toContainText('0 of 10 points left');
    expect(await page.getByTestId('stat-max_hp').textContent()).not.toBe(hpBefore);
    await shot(page, 'c3-attributes');
    await page.getByTestId('creation-next').click();

    // Traits: Silver Tongue paid for by Frail.
    await expect(creation).toHaveAttribute('data-step', 'traits');
    await page.getByTestId('trait-trait.silver_tongue').click();
    await page.getByTestId('trait-trait.frail').click();
    await shot(page, 'c4-traits');
    await page.getByTestId('creation-next').click();

    await expect(creation).toHaveAttribute('data-step', 'echoes');
    await shot(page, 'c5-echoes');
    await page.getByTestId('creation-next').click();

    await expect(creation).toHaveAttribute('data-step', 'name');
    await page.getByTestId('creation-name').fill('Shen Wuya');
    await expect(page.getByTestId('creation-seed')).toHaveValue('jade-0001');
    await shot(page, 'c6-name');
    await page.getByTestId('creation-next').click();

    await expect(creation).toHaveAttribute('data-step', 'confirm');
    await expect(page.getByTestId('creation-problems')).toHaveCount(0);
    expect((await page.evaluate(() => window.__BOJS__!.creation()))?.problems).toEqual([]);
    await shot(page, 'c7-confirm');
    await page.getByTestId('creation-begin').click();

    await page.waitForFunction(() => window.__BOJS__!.state() !== null && window.__BOJS__!.scene() === 'diorama');
    await expect(page.getByTestId('zone-label')).toHaveText('Bamboo Dormitories');
    const capsule = await page.evaluate(() => window.__BOJS__!.capsule());
    const choices: CreationChoices = {
      name: 'Shen Wuya',
      origin: 'origin.disgraced_duelist',
      root: 'root.dual',
      rootElements: ['fire', 'metal'],
      attributeSpend: { constitution: 4, agility: 4, willpower: 2 },
      traits: ['trait.silver_tongue', 'trait.frail'],
      carriedEchoes: [],
      heirloom: null,
      seed: 'jade-0001',
    };
    expect(capsule?.creation).toMatchObject({ ...choices, attributeSpend: expect.objectContaining(choices.attributeSpend) });
    // The browser's run is the one core builds from those choices.
    const built = createRun(capsule!.creation, createMeta(REPLAY_PROFILE), buildContentDB());
    if (!built.ok) throw new Error(built.errors.join('; '));
    const state = await page.evaluate(() => window.__BOJS__!.state()!);
    expect(state.character).toMatchObject({
      name: 'Shen Wuya',
      origin: 'origin.disgraced_duelist',
      root: { def: 'root.dual', elements: ['fire', 'metal'] },
      traits: ['trait.silver_tongue', 'trait.frail'],
      attributes: built.run.character.attributes,
    });
    expect(state.world.location.zone).toBe('zone.bamboo_dormitories');
    expect(state.journal.map((q) => q.id)).toContain('quest.the_thrown_duel');
    await page.waitForTimeout(400);
    await shot(page, 'c8-dormitories');
    expect(pageErrors).toEqual([]);
  });
});

test.describe('M6 conversations and the journal', () => {
  test('talk → a checked choice → the quest moves → the journal shows it', async ({ page }) => {
    await ready(page, '&run=new&scene=diorama&zone=zone.herb_garden&at=6,4&slot=1');
    await page.evaluate(() => window.__BOJS__!.dispatch({ type: 'talk', npc: 'npc.pill_master_ouyang' }));
    const box = page.getByTestId('dialogue');
    await expect(box).toHaveAttribute('data-tree', 'dlg.pill_master_ouyang');
    await expect(page.getByTestId('dialogue-speaker')).toContainText('Pill Master Ouyang Qin');
    await expect(page.getByTestId('portrait')).toBeVisible();
    // An odds badge on the checked choice; a reason on the one she will not hear yet.
    await expect(page.locator('[data-choice="grind"] [data-testid="odds-badge"]')).toHaveText(/^\[Alchemy \d{1,3}%\]$/);
    await expect(page.locator('[data-choice="appraise"] [data-testid="choice-reason"]')).toContainText('Requires 1 favor');
    await expect(page.getByTestId('dock')).toHaveCount(0);
    await shot(page, 'd1-ouyang');

    await page.locator('[data-choice="master"]').click();
    const heard = await page.evaluate(() => window.__BOJS__!.state()!.journal.find((q) => q.id === 'quest.masters_last_recipe'));
    expect(heard).toMatchObject({ status: 'active', stage: 'heard' });
    await page.keyboard.press('Escape');
    await expect(box).toHaveCount(0);

    // Night at the Black Market: Auntie Rong, a whisper, and the check.
    await page.evaluate(() => {
      window.__BOJS__!.setSlot!(3);
      window.__BOJS__!.teleport!('zone.black_market', 22, 12);
    });
    await page.evaluate(() => window.__BOJS__!.dispatch({ type: 'talk', npc: 'npc.auntie_rong' }));
    await expect(box).toHaveAttribute('data-tree', 'dlg.auntie_rong');
    await expect(page.getByTestId('dialogue-whisper')).toHaveAttribute('data-perceived', /genuine|suspicious|flawed/);
    const badge = page.locator('[data-choice="mirror"] [data-testid="odds-badge"]');
    await expect(badge).toHaveText(/^\[Alchemy \d{1,3}%\]$/);
    const odds = await page.evaluate(() => window.__BOJS__!.state()!.dialogue!.choices.find((c) => c.id === 'mirror')!.check!.odds);
    expect(odds).toBeGreaterThan(0.2);
    await shot(page, 'd2-rong');

    await page.locator('[data-choice="mirror"]').click();
    const check = page.getByTestId('dialogue-check');
    await expect(check).toBeVisible();
    const passed = (await check.getAttribute('data-passed')) === 'true';
    const event = await page.evaluate(() => window.__BOJS__!.events().findLast((e) => e.event.type === 'check')?.event);
    expect(event).toMatchObject({ type: 'check', label: 'Jog her memory', passed });
    const quest = await page.evaluate(() => window.__BOJS__!.state()!.journal.find((q) => q.id === 'quest.masters_last_recipe')!);
    expect(quest.stage).toBe(passed ? 'trail' : 'heard');
    await expect(box).toHaveAttribute('data-node', passed ? 'trail' : 'forgot');
    await shot(page, 'd3-check');
    // Rong has nothing more to say on either branch: the line offers its own way out.
    await page.getByTestId('dialogue-end').click();
    await expect(box).toHaveCount(0);

    // The journal: the quest at its current stage, with its countdown.
    await page.keyboard.press('j');
    const entry = page.locator('[data-testid="journal-quest"][data-quest="quest.masters_last_recipe"]');
    await expect(entry).toHaveAttribute('data-stage', quest.stage);
    await expect(entry.getByTestId('journal-entry')).toHaveText(quest.journal);
    await expect(entry.getByTestId('journal-deadline')).toContainText(`${quest.daysLeft} days left`);
    await shot(page, 'j1-quests');
    await page.getByTestId('journal-tab-factions').click();
    await expect(page.locator('[data-testid^="faction-"]')).toHaveCount(5);
    await expect(page.getByTestId('faction-pill_pavilion').getByTestId('endorsement')).toContainText('60');
    await shot(page, 'j2-factions');
    expect(await page.evaluate(() => window.__BOJS__!.sect().panel)).toEqual({ kind: 'journal', tab: 'factions' });
  });

  test('the Black Market by lantern light, at night', async ({ page }) => {
    await ready(page, '&scene=diorama&zone=zone.black_market&at=16,10&slot=3');
    const info = await page.evaluate(() => window.__BOJS__!.renderInfo());
    expect(info.calls).toBeLessThanOrEqual(DRAW_BUDGET.calls);
    await shot(page, 'b1-black-market-night');
  });
});

test.describe('M6 Day 30', () => {
  const saves = assessmentSaves();

  test('Rest on Day 29 night opens the Dawn audit; the final hold is the climb', async ({ page }) => {
    await resume(page, saves.eve);
    await expect(page.getByTestId('slot-label')).toHaveText('Day 29 · Night');
    await page.getByTestId('advance-slot').click();
    const screen = page.getByTestId('assessment');
    await expect(screen).toHaveAttribute('data-phase', 'dawn');
    const candidates = await page.evaluate(() => window.__BOJS__!.state()!.assessment!.candidates.length);
    await expect(page.locator('[data-testid="audit-table"] tbody tr')).toHaveCount(candidates);
    await expect(page.getByTestId('examiner-line')).toContainText('Examiner Yan');
    await shot(page, 'a1-dawn');

    await page.getByTestId('advance-assessment').click();
    const hold = page.getByTestId('minigame');
    await expect(hold).toHaveAttribute('data-kind', 'body_tempering');
    await expect(hold).toContainText('The Jade Steps: the Final Hold');
    await page.getByTestId('minigame-abandon').click();
    await page.getByTestId('minigame-continue').click();
    await expect(screen).toHaveAttribute('data-phase', 'morning');
    await expect(page.getByTestId('reading')).toContainText('Final hold');
  });

  test('the bracket and the summit duel boot within the draw budget', async ({ page }) => {
    await resume(page, saves.morning);
    const screen = page.getByTestId('assessment');
    await expect(screen).toHaveAttribute('data-phase', 'morning');
    await expect(page.locator('[data-testid="climb"] [data-candidate="player"]')).toHaveAttribute('data-steps', '99');
    await shot(page, 'a2-morning');

    await page.getByTestId('advance-assessment').click();
    await expect(screen).toHaveAttribute('data-phase', 'afternoon');
    await expect(page.getByTestId('bracket-match')).toHaveCount(7);
    await expect(page.getByTestId('bracket').locator('[data-round="0"] [data-testid="bracket-match"]')).toHaveCount(4);
    await shot(page, 'a3-quarter-finals');

    await expect(page.getByTestId('advance-assessment')).toHaveText(/Fight the Semi-finals/);
    await page.getByTestId('advance-assessment').click();
    await page.waitForFunction(() => window.__BOJS__!.battle() !== null && window.__BOJS__!.renderInfo().frames >= 2);
    await expect(screen).toHaveCount(0);
    expect(await page.evaluate(() => window.__BOJS__!.battle()!.arena)).toBe('arena.jade_summit');
    await page.waitForTimeout(600);
    const info = await page.evaluate(() => window.__BOJS__!.renderInfo());
    expect(info.calls).toBeLessThanOrEqual(DRAW_BUDGET.calls);
    expect(info.triangles).toBeLessThanOrEqual(DRAW_BUDGET.triangles);
    await shot(page, 'a4-summit-duel');
  });

  test('the final, then the verdict scroll: every candidate ranked, three sealed', async ({ page }) => {
    await resume(page, saves.bracket);
    const screen = page.getByTestId('assessment');
    await expect(screen).toHaveAttribute('data-phase', 'afternoon');
    await expect(page.getByTestId('champion')).toBeVisible();
    await shot(page, 'a5-final');
    await expect(page.getByTestId('advance-assessment')).toHaveText(/Hear the verdict/);
    await page.getByTestId('advance-assessment').click();
    await expect(screen).toHaveAttribute('data-phase', 'night');
    const result = await page.evaluate(() => window.__BOJS__!.state()!.assessment!.result!);
    await expect(page.locator('[data-testid="verdict"] tbody tr')).toHaveCount(result.entries.length);
    await expect(page.getByTestId('verdict-outcome')).toHaveAttribute('data-rank', String(result.playerRank));
    expect(result.promoted).toHaveLength(3);
    const ended = await page.evaluate(() => window.__BOJS__!.state()!.ended);
    expect(ended?.kind).toBe(result.promoted.includes('player') ? 'promoted' : 'missed_cutoff');
    await shot(page, 'a6-verdict');
    await page.getByTestId('assessment-title').click();
    await expect(page.getByTestId('title')).toBeVisible();
    await expect(page.getByTestId('enter-sect')).toHaveText('Enter the Sect');
  });
});
