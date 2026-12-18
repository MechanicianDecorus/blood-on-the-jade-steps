/**
 * M4 browser gate (docs/08 M4, docs/04 §3–§5, risk R3): every minigame boots
 * on its own scene (`?scene=minigame:<kind>&tier=2&freeze=1`), is played with
 * scripted input through the real controls (keyboard for the timing games,
 * clicks for the puzzles) and reaches its result screen. The session the UI
 * ended with must hash to what core replays from the same pending seed and
 * input log, and the run the UI resolved to must be the run `reduce` makes
 * of that `resolve_minigame` (R3: what the player saw is what core applied).
 *
 * The script is a perfect player's log, computed here in Node from the page's
 * own pending run (tools/lib/players.ts). Frozen pages do not run the fixed
 * step, so timing games advance through `__BOJS__.minigameAdvance`. Shots of
 * the active and result states go to artifacts/m4/ at deviceScaleFactor 2.
 */
import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { replaySession, sessionHash } from '../../src/core/minigames/session.ts';
import { Rng } from '../../src/core/rng/prng.ts';
import { reduce } from '../../src/core/run/reduce.ts';
import type { MinigameInput, MinigameKey, MinigameKind, RunSaveState } from '../../src/core/schema/index.ts';
import { stateHash } from '../../src/core/util/json.ts';
import { buildContentDB } from '../../src/data/index.ts';
import { makePlayer, playSession } from '../../tools/lib/players.ts';

type Kind = Exclude<MinigameKind, 'inheritance_trial'>;
type Move = Exclude<MinigameInput, { kind: 'press' | 'release' }>;

const content = buildContentDB();
const SHOTS = 'artifacts/m4';
const TIER = 2;
const KINDS: readonly Kind[] = ['qi_gathering', 'body_tempering', 'pill_refining', 'meridian_circulation', 'scripture_study'];

/** The physical key the script presses for each sim key (ui/minigames/keys.ts). */
const CODES: Readonly<Partial<Record<Kind, Partial<Record<MinigameKey, string>>>>> = {
  qi_gathering: { breath: 'Space' },
  body_tempering: { confirm: 'KeyJ', left: 'ArrowLeft', right: 'ArrowRight' },
  pill_refining: { bellows: 'KeyB', drop: 'KeyF' },
};

test.use({ deviceScaleFactor: 2 });

async function boot(page: Page, kind: Kind): Promise<RunSaveState> {
  await page.goto(`/?seed=jade-0001&freeze=1&scene=minigame:${kind}&tier=${TIER}`);
  await page.waitForFunction(() => window.__BOJS__?.ready() === true, undefined, { timeout: 30_000 });
  await expect(page.getByTestId('minigame')).toHaveAttribute('data-kind', kind);
  const run = await page.evaluate(() => window.__BOJS__!.rawRun!());
  if (!run || run.pending?.kind !== 'minigame') throw new Error(`${kind}: no session is pending`);
  return run;
}

const panel = (page: Page) => page.getByTestId('minigame').locator('section').first();

async function shoot(page: Page, kind: Kind, state: 'active' | 'result'): Promise<void> {
  await panel(page).screenshot({ path: `${SHOTS}/${kind}-${state}.png`, animations: 'disabled' });
}

async function advance(page: Page, ticks: number): Promise<number> {
  return page.evaluate((n) => window.__BOJS__!.minigameAdvance!(n), Math.max(0, ticks));
}

/** Replays the logged key changes through the keyboard, tick by tick. */
async function playTiming(page: Page, kind: Kind, inputs: readonly MinigameInput[], endTick: number): Promise<void> {
  const codes = CODES[kind] ?? {};
  // The cauldron's keys are taps: a press is let go at once (the driver stamps the release a tick later).
  const taps = kind === 'pill_refining';
  const held = new Set<string>();
  const shotAt = Math.floor(endTick * 0.45);
  let shot = false;
  let clock = 0;
  await page.getByTestId('minigame-begin').click();
  await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'play');
  for (const input of inputs) {
    if (input.kind !== 'press' && input.kind !== 'release') continue;
    if (!shot && input.tick >= shotAt) {
      clock = await advance(page, shotAt - clock);
      await shoot(page, kind, 'active');
      shot = true;
    }
    if (input.tick > clock) clock = await advance(page, input.tick - clock);
    const code = codes[input.key];
    if (!code) throw new Error(`${kind}: no key for ${input.key}`);
    if (input.kind === 'press' && !held.has(code)) {
      await page.keyboard.down(code);
      held.add(code);
      if (taps) {
        await page.keyboard.up(code);
        held.delete(code);
      }
    } else if (input.kind === 'release' && held.has(code)) {
      await page.keyboard.up(code);
      held.delete(code);
    }
  }
  await advance(page, endTick + 120 - clock);
}

/** Makes each logged move with the control a player would use. */
async function playPuzzle(page: Page, kind: Kind, moves: readonly MinigameInput[]): Promise<void> {
  const shotAt = Math.floor(moves.length * 0.5);
  for (const [i, m] of (moves as readonly Move[]).entries()) {
    if (i === shotAt) await shoot(page, kind, 'active');
    switch (m.kind) {
      case 'route':
        await page.locator(`[data-node="${m.to}"]`).click();
        break;
      case 'place':
        await page.locator(`[data-cell="${m.cell}"]`).click();
        await page.locator(`[data-glyph="${m.glyph}"]`).click();
        break;
      case 'clear':
        if (kind === 'meridian_circulation') await page.getByRole('button', { name: /^Take back/ }).click();
        else {
          await page.locator(`[data-cell="${m.cell}"]`).click();
          await page.getByRole('button', { name: /^Clear/ }).click();
        }
        break;
      case 'mark_tamper':
        await page.locator(`[data-seal="${m.row}"]`).click();
        break;
      case 'hint':
        await page.getByRole('button', { name: /^Hint/ }).click();
        break;
      case 'submit':
        await page.getByTestId('submit').click();
        break;
      case 'abort':
        await page.getByTestId('minigame-abandon').click();
        break;
    }
  }
}

test.describe('M4 minigames', () => {
  mkdirSync(SHOTS, { recursive: true });

  for (const kind of KINDS) {
    test(`${kind}: scripted play reaches the result and replays to the same hash (R3)`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      const before = await boot(page, kind);
      const script = playSession(before, content, makePlayer('perfect', Rng.fromSeed('e2e')));
      if (!script) throw new Error(`${kind}: nothing to play`);

      if (script.session.family === 'timing') {
        await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'ready');
        await playTiming(page, kind, script.inputs, script.endTick);
      } else {
        await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'play');
        await playPuzzle(page, kind, script.inputs);
      }

      await expect(page.getByTestId('minigame-result')).toBeVisible();
      await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'result');
      const probe = await page.evaluate(() => window.__BOJS__!.minigame());
      if (!probe?.outcome) throw new Error(`${kind}: the session did not resolve`);

      // R3: core replays the UI's log from the same seed to the very same session…
      const replay = replaySession(before, content, probe.inputs, probe.endTick);
      if (typeof replay === 'string') throw new Error(`${kind}: replay refused: ${replay}`);
      expect(probe.hash).toBe(sessionHash(replay.session));
      expect(probe.outcome.grade).toBe(replay.result.grade);
      expect(probe.outcome.score).toBe(replay.result.score);
      // …and the run the UI resolved to is the run reduce makes of that command.
      const resolved = reduce(before, { type: 'resolve_minigame', inputs: probe.inputs, endTick: probe.endTick }, content);
      const after = await page.evaluate(() => window.__BOJS__!.rawRun!());
      expect(stateHash(after)).toBe(stateHash(resolved.run));
      expect(after?.pending ?? null).toBeNull();

      // The scripted perfect player earns the top grade through the real controls.
      expect(probe.outcome.grade).toBe('S');
      await expect(page.getByTestId('minigame-grade')).toHaveText('S');
      await shoot(page, kind, 'result');

      await page.getByTestId('minigame-continue').click();
      await expect(page.getByTestId('minigame')).toHaveCount(0);
      expect(pageErrors).toEqual([]);
    });
  }

  test('abandoning a timing game mid-session replays to the same hash', async ({ page }) => {
    const before = await boot(page, 'pill_refining');
    await page.keyboard.press('Space'); // the ready card starts on Space…
    await expect(page.getByTestId('minigame')).toHaveAttribute('data-phase', 'play');
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('KeyB'); // …and the cauldron takes it from there
      await advance(page, 25);
    }
    await page.keyboard.down('KeyF');
    await advance(page, 3);
    await page.keyboard.up('KeyF');
    const clock = await advance(page, 40);
    await page.getByTestId('minigame-abandon').click();
    await expect(page.getByTestId('minigame-result')).toBeVisible();

    const probe = await page.evaluate(() => window.__BOJS__!.minigame());
    if (!probe?.outcome) throw new Error('the abandoned session did not resolve');
    expect(probe.endTick).toBe(clock);
    expect(probe.inputs.filter((i) => i.kind === 'press').map((i) => i.key)).toEqual([...new Array<string>(6).fill('bellows'), 'drop']);
    const replay = replaySession(before, content, probe.inputs, probe.endTick);
    if (typeof replay === 'string') throw new Error(`replay refused: ${replay}`);
    expect(probe.hash).toBe(sessionHash(replay.session));
    expect(probe.outcome.grade).toBe(replay.result.grade);
    await expect(page.getByTestId('minigame-result')).toHaveAttribute('data-grade', replay.result.grade);
  });
});
