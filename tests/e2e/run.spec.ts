/**
 * M1 browser gate (docs/08 M1, docs/01 §4.3): the State Bridge works end to end
 * in the real app. `window.__BOJS__.state()` is a perceived snapshot (no hidden
 * truth), `dispatch()` drives the reducer and returns events, `capsule()`
 * records the commands, and the autosave resumes the run after a reload.
 */
import { expect, test, type Page } from '@playwright/test';

const URL = '/?seed=jade-0001&freeze=1';
const REST = { type: 'commit_activity', params: { activity: 'rest' } } as const;

async function boot(page: Page): Promise<void> {
  await page.goto(URL);
  await page.waitForFunction(() => window.__BOJS__?.ready() === true, undefined, { timeout: 30_000 });
}

test.describe('M1 run skeleton', () => {
  test('quick-start, dispatch, perceived state and capsule', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await boot(page);

    expect(await page.evaluate(() => window.__BOJS__?.state())).toBeNull();
    await page.getByRole('button', { name: 'Begin a run' }).click();
    await expect(page.getByTestId('run-slot')).toHaveText('Day 1 · Dawn');
    await expect(page.getByTestId('slot-label')).toHaveText('Day 1 · Dawn');

    const before = await page.evaluate(() => window.__BOJS__!.eventSeq());
    const events = await page.evaluate((cmd) => window.__BOJS__!.dispatch(cmd as never), REST);
    expect(events.map((e) => e.type)).toEqual(['slot_advanced']);
    expect(await page.evaluate(() => window.__BOJS__!.eventSeq())).toBe(before + 1);
    await expect(page.getByTestId('run-slot')).toHaveText('Day 1 · Morning');

    const state = await page.evaluate(() => window.__BOJS__!.state());
    expect(state).toMatchObject({ seed: 'jade-0001', calendar: { slot: 1, day: 1, timeSlot: 'morning' } });
    // Perception Firewall: no hidden-truth keys anywhere in the snapshot.
    const json = JSON.stringify(state);
    for (const key of ['flaws', 'falsified', 'falsifiedMerit', 'corrupted', 'rng', 'outcome']) expect(json).not.toContain(`"${key}"`);

    // Not-yet features are denied, never thrown.
    const denied = await page.evaluate(() => window.__BOJS__!.dispatch({ type: 'talk', npc: 'npc.steward_pang' }));
    expect(denied).toEqual([{ type: 'denied', reason: 'dialogue arrives with the M6 cRPG layer' }]);

    // The HUD buttons drive the same bridge: commit, then resolve the stub minigame.
    await page.getByRole('button', { name: 'Cultivate' }).click();
    await expect(page.getByTestId('run-pending')).toContainText('qi gathering');
    await page.getByRole('button', { name: 'Resolve' }).click();
    await expect(page.getByTestId('run-slot')).toHaveText('Day 1 · Afternoon');

    const capsule = await page.evaluate(() => window.__BOJS__!.capsule());
    expect(capsule?.seed).toBe('jade-0001');
    expect(capsule?.creation.seed).toBe('jade-0001');
    expect(capsule?.commands.map((c) => c.type)).toEqual(['commit_activity', 'talk', 'commit_activity', 'auto_resolve_minigame']);
    expect(pageErrors).toEqual([]);
  });

  test('the autosave resumes the run (and its capsule) after a reload', async ({ page }) => {
    await boot(page);
    await page.evaluate(() => window.__BOJS__!.newRun!());
    for (let i = 0; i < 5; i++) await page.evaluate((cmd) => window.__BOJS__!.dispatch(cmd as never), REST);
    expect(await page.evaluate(() => localStorage.getItem('bojs.run.v1') !== null)).toBe(true);

    await page.reload();
    await page.waitForFunction(() => window.__BOJS__?.ready() === true, undefined, { timeout: 30_000 });
    expect(await page.evaluate(() => window.__BOJS__!.state()?.calendar.slot)).toBe(5);
    await expect(page.getByTestId('run-slot')).toHaveText('Day 2 · Morning');
    expect(await page.evaluate(() => window.__BOJS__!.capsule()?.commands.length)).toBe(5);
  });

  test('abandoning ends the run and offers a new one', async ({ page }) => {
    await boot(page);
    await page.getByRole('button', { name: 'Begin a run' }).click();
    await page.getByRole('button', { name: 'Abandon' }).click();
    await expect(page.getByTestId('run-ended')).toContainText('abandoned');
    const after = await page.evaluate((cmd) => window.__BOJS__!.dispatch(cmd as never), REST);
    expect(after).toEqual([{ type: 'denied', reason: 'the run has ended' }]);
    await page.getByRole('button', { name: 'Begin again' }).click();
    await expect(page.getByTestId('run-slot')).toHaveText('Day 1 · Dawn');
  });
});
