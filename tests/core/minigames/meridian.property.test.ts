/**
 * Meridian Circulation generator properties (docs/04 §5.1, docs/08 M4 gate):
 * over 10,000 seeds, every tier and random meridian damage, the planted circuit
 * is a legal route within the move limit, so every puzzle is solvable.
 */
import { describe, expect, it } from 'vitest';
import { edgeCapacity, edgeIndex, generateMeridianPuzzle } from '../../../src/core/minigames/meridian/generate';
import { meridianSim, routeComplete } from '../../../src/core/minigames/meridian/sim';
import { deriveState, Rng } from '../../../src/core/rng/prng';
import type { Meridian, MeridianCirculationParams, MeridianMap, MinigameContext } from '../../../src/core/schema';
import { MERIDIAN_CONDITIONS, MERIDIANS } from '../../../src/core/schema';
import { content } from '../../helpers/run';

const SEEDS = 10_000;
const DEF = content.minigames.get('meridian_circulation');
const TIERS = DEF.tiers.map((t) => t.params as MeridianCirculationParams);

/** Seed i: a tier, a damaged body (one meridian in five hurt) and the clear targets. */
function caseFor(i: number): { params: MeridianCirculationParams; meridians: MeridianMap; targets: Meridian[]; ctx: MinigameContext } {
  const rng = Rng.fromSeed(`meridian-case-${i}`);
  const params = TIERS[i % TIERS.length] as MeridianCirculationParams;
  const meridians = Object.fromEntries(
    MERIDIANS.map((m) => [m, rng.chance(0.2) ? rng.pick(MERIDIAN_CONDITIONS) : 'open']),
  ) as MeridianMap;
  const targets = MERIDIANS.filter((m) => meridians[m] === 'strained' || meridians[m] === 'blocked').slice(0, 3);
  const purpose = targets.length > 0 && rng.chance(0.5) ? 'clear' : 'breakthrough';
  return { params, meridians, targets, ctx: { kind: 'meridian_circulation', purpose, targets: purpose === 'clear' ? targets : [] } };
}

describe('meridian circulation: every generated circuit is solvable', () => {
  it(`the planted circuit is legal on ${SEEDS.toLocaleString('en')} seeds`, () => {
    const problems: string[] = [];
    for (let i = 0; i < SEEDS && problems.length < 5; i++) {
      const c = caseFor(i);
      const seed = deriveState(`meridian-${i}`, 'minigame');
      const p = generateMeridianPuzzle(c.params, seed, c.meridians, c.ctx.kind === 'meridian_circulation' ? c.ctx.targets : []);
      const fail = (why: string): void => void problems.push(`seed ${i}: ${why}`);
      if (p.planted[0] !== 0 || p.planted.at(-1) !== 0) fail('the circuit must start and end at the dantian');
      if (p.planted.length - 1 > p.moveLimit) fail(`planted ${p.planted.length - 1} moves > limit ${p.moveLimit}`);
      if (p.planted.length < 4) fail('a circuit needs at least three channels');
      const blockages = p.nodes.flatMap((n, k) => (n.blockage ? [k] : []));
      if (blockages.length === 0 || !blockages.every((b) => p.planted.includes(b))) fail('the circuit misses a blockage');
      const used = new Map<number, number>();
      for (let k = 0; k + 1 < p.planted.length; k++) {
        const e = edgeIndex(p.edges, p.planted[k] as number, p.planted[k + 1] as number);
        const edge = p.edges[e];
        if (!edge) {
          fail(`no channel ${p.planted[k]}–${p.planted[k + 1]}`);
          continue;
        }
        if (edge.impassable || c.meridians[edge.meridian] === 'fractured') fail(`planted channel along fractured ${edge.meridian}`);
        used.set(e, (used.get(e) ?? 0) + 1);
        if ((used.get(e) ?? 0) > edgeCapacity(edge, p.capacity)) fail('a planted channel is over capacity');
        if ((used.get(e) ?? 0) > 1) fail('the planted circuit reuses a channel');
      }
      // Driving the real sim along the planted route closes the circuit, crack-free.
      let s = meridianSim.init(c.params, seed, c.ctx, { yield: 1, setup: { kind: 'meridian_circulation', meridians: c.meridians } });
      for (let k = 0; k + 1 < p.planted.length; k++) s = meridianSim.step(s, [{ kind: 'route', from: p.planted[k] as number, to: p.planted[k + 1] as number }]);
      if (s.outcome !== 'success' || !routeComplete(s) || s.cracks.length > 0 || s.refused > 0) fail(`sim outcome ${s.outcome}`);
    }
    expect(problems).toEqual([]);
  });

  it('a puzzle is a pure function of its seed', () => {
    for (let i = 0; i < 50; i++) {
      const c = caseFor(i);
      const seed = deriveState(`meridian-${i}`, 'minigame');
      expect(generateMeridianPuzzle(c.params, seed, c.meridians, c.targets)).toEqual(generateMeridianPuzzle(c.params, seed, c.meridians, c.targets));
    }
  });

  it('channels along fractured meridians are impassable, strained ones fragile', () => {
    const meridians = Object.fromEntries(MERIDIANS.map((m) => [m, 'open'])) as MeridianMap;
    meridians.lung = 'fractured';
    meridians.heart = 'strained';
    let impassable = 0;
    for (let i = 0; i < 200; i++) {
      const p = generateMeridianPuzzle(TIERS[4] as MeridianCirculationParams, deriveState(`m-${i}`, 'minigame'), meridians, []);
      for (const e of p.edges) {
        if (e.meridian === 'lung') expect(e.impassable).toBe(true);
        if (e.meridian === 'heart') expect(e.fragile).toBe(true);
        if (e.impassable) {
          expect(e.meridian).toBe('lung');
          impassable++;
        }
      }
    }
    expect(impassable).toBeGreaterThan(0);
  });
});
