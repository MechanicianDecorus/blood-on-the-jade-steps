/**
 * @module core/minigames/pillRefining
 * The Cauldron 炼丹 (docs/04 §4.3). Heat 0..1000 sinks by `heatDriftPerTick`
 * (plus ± `heatNoise` when the refiner's toxicity shakes the hands); each
 * `bellows` press adds `bellowsHeat`. The recipe's HeatPhases each set a band
 * and maybe a herb to `drop` while in band, within `dropWindowTicks` of
 * (re-)entering it.
 *
 *   dross      every out-of-band tick after a phase's first PHASE_GRACE ticks
 *              adds `drossPerOffBandTick`.
 *   drops      a drop out of band / out of the window wastes the herb; a phase
 *              ending with its herb still in hand misses it. Each costs
 *              DROP_PENALTY of score and one step of pill quality.
 *   blowout    heat ≥ `blowoutHeat`: catastrophe. Herbs lost, injury +1 (burns),
 *              10 stones for the shed repairs, grade F.
 *   score      1 − dross / maxDross − DROP_PENALTY × bad drops, where maxDross =
 *              MAX_DROSS_SHARE of every graded tick spent out of band.
 *   output     outputQty × grade yield × vessel; quality S → low_spirit, A/B →
 *              mortal, C/F → cracked (one step lower per bad drop); toxicity per
 *              dose × {S .5, A .75, B 1, C 1.5}.
 *   flaws      a herb dropped cleanly passes its hidden flaw into the pills
 *              (PILL_FLAWS): heavy_metal doubles the dose's toxicity,
 *              rotten_binder halves potency and costs purity 5, fire_poison is a
 *              coin-flip Qi Deviation. A fire-poisoned herb also spikes the heat
 *              by FIRE_POISON_SPIKE when it hits the cauldron: a fair tell.
 */
import { Rng } from '../rng/prng.ts';
import type {
  Effect,
  Grade,
  HiddenFlaw,
  HiddenFlawKind,
  PillRefinement,
  PillRefiningParams,
  QualityTier,
  RngState,
} from '../schema/index.ts';
import { QUALITY_TIERS } from '../schema/index.ts';
import { clamp01, GRADE_YIELD, gradeFor, isAbort, pressed, routineScore, type MinigameSim, type SessionHerb } from './framework.ts';
import type { HeatPhase, MinigameContext } from '../schema/index.ts';

export const HEAT_MAX = 1000;
export const START_HEAT = 150;
export const PHASE_GRACE = 120;
export const MAX_DROSS_SHARE = 0.4;
export const DROP_PENALTY = 0.25;
export const FIRE_POISON_SPIKE = 80;
/** The gauge needle of a rotten-binder drop "sticks" this long (a perception-gated tell). */
export const GAUGE_STICK_TICKS = 30;
export const BLOWOUT_REPAIR = 10;

export const GRADE_QUALITY: Readonly<Record<Grade, QualityTier>> = {
  S: 'low_spirit',
  A: 'mortal',
  B: 'mortal',
  C: 'cracked',
  F: 'cracked',
};
export const GRADE_TOXICITY: Readonly<Record<Grade, number>> = { S: 0.5, A: 0.75, B: 1, C: 1.5, F: 1.5 };
export const QUALITY_POTENCY: Readonly<Partial<Record<QualityTier, number>>> = {
  cracked: 0.75,
  mortal: 1,
  low_spirit: 1.25,
  mid_spirit: 1.5,
  peak_spirit: 2,
};
export const ALCHEMY_XP: Readonly<Record<Grade, number>> = { S: 8, A: 6, B: 5, C: 3, F: 1 };

export type DropState = 'none' | 'pending' | 'ok' | 'wasted' | 'missed';

export interface PillRefiningState {
  readonly params: PillRefiningParams;
  readonly ctx: Extract<MinigameContext, { kind: 'pill_refining' }>;
  readonly yieldMult: number;
  readonly vessel: number;
  readonly phases: readonly HeatPhase[];
  readonly herbs: readonly SessionHerb[];
  readonly heatNoise: number;
  readonly rng: RngState;
  readonly tick: number;
  readonly heat: number;
  readonly phase: number;
  readonly phaseTick: number;
  readonly inBandSince: number | null;
  readonly drops: readonly DropState[];
  readonly dross: number;
  readonly maxDross: number;
  /** Latest herb to hit the cauldron (drives the smoke / gauge-stick tells). */
  readonly lastDrop: { readonly tick: number; readonly herb: number; readonly heat: number } | null;
  readonly blowout: boolean;
  readonly aborted: boolean;
  readonly done: boolean;
}

export const inBand = (heat: number, band: readonly [number, number]): boolean => heat >= band[0] && heat <= band[1];

export const pillRefiningSim: MinigameSim<'pill_refining', PillRefiningState> = {
  kind: 'pill_refining',
  family: 'timing',

  init(params, seed, ctx, mods) {
    if (ctx.kind !== 'pill_refining' || mods.setup.kind !== 'pill_refining') throw new Error('pill_refining needs its context and setup');
    const { phases, herbs, heatNoise, vessel } = mods.setup;
    const graded = phases.reduce((n, p) => n + Math.max(0, p.durationTicks - PHASE_GRACE), 0);
    return {
      params,
      ctx,
      yieldMult: mods.yield,
      vessel,
      phases,
      herbs,
      heatNoise,
      rng: Rng.fromState(seed).fork('pill_refining').state(),
      tick: 0,
      heat: START_HEAT,
      phase: 0,
      phaseTick: 0,
      inBandSince: null,
      drops: phases.map((p): DropState => (p.dropHerb === null ? 'none' : 'pending')),
      dross: 0,
      maxDross: Math.max(1, graded * params.drossPerOffBandTick * MAX_DROSS_SHARE),
      lastDrop: null,
      blowout: false,
      aborted: false,
      done: phases.length === 0,
    };
  },

  step(state, inputs) {
    if (state.done) return state;
    if (isAbort(inputs)) return { ...state, aborted: true, done: true };
    const p = state.params;
    const phase = state.phases[state.phase];
    if (!phase) return { ...state, done: true };
    let heat = state.heat;
    let drops = state.drops;
    let lastDrop = state.lastDrop;
    if (pressed(inputs, 'bellows')) heat += p.bellowsHeat;
    if (pressed(inputs, 'drop') && phase.dropHerb !== null && drops[state.phase] === 'pending') {
      const since = state.inBandSince;
      const ok = inBand(heat, phase.band) && since !== null && state.tick - since <= p.dropWindowTicks;
      drops = withDrop(drops, state.phase, ok ? 'ok' : 'wasted');
      lastDrop = { tick: state.tick, herb: phase.dropHerb, heat };
      if (state.herbs[phase.dropHerb]?.flaws.includes('fire_poison')) heat += FIRE_POISON_SPIKE;
    }
    const rng = Rng.fromState(state.rng);
    heat -= p.heatDriftPerTick;
    if (state.heatNoise > 0) heat += rng.int(-state.heatNoise, state.heatNoise);
    if (heat >= p.blowoutHeat) return { ...state, heat: Math.min(HEAT_MAX, heat), drops, lastDrop, rng: rng.state(), blowout: true, done: true, tick: state.tick + 1 };
    heat = Math.max(0, Math.min(HEAT_MAX, heat));
    const banded = inBand(heat, phase.band);
    const inBandSince = banded ? (state.inBandSince ?? state.tick) : null;
    const dross = !banded && state.phaseTick >= PHASE_GRACE ? state.dross + p.drossPerOffBandTick : state.dross;

    const tick = state.tick + 1;
    let phaseIndex = state.phase;
    let phaseTick = state.phaseTick + 1;
    let since = inBandSince;
    if (phaseTick >= phase.durationTicks) {
      if (drops[phaseIndex] === 'pending') drops = withDrop(drops, phaseIndex, 'missed');
      phaseIndex += 1;
      phaseTick = 0;
      since = null;
    }
    const done = phaseIndex >= state.phases.length;
    return { ...state, rng: rng.state(), tick, heat, phase: phaseIndex, phaseTick, inBandSince: since, drops, dross, lastDrop, done };
  },

  done: (s) => s.done,
  clock: (s) => s.tick,
  score: refiningScore,

  result(s, run, content, routine) {
    const def = content.minigames.get('pill_refining');
    const recipe = content.recipes.get(s.ctx.recipe);
    const score = routine ? routineScore(def.grades, routine) : refiningScore(s);
    const grade: Grade = routine ?? (s.blowout || s.aborted ? 'F' : gradeFor(score, def.grades));
    const effects: Effect[] = s.herbs.map((h) => ({ kind: 'take_instance', instance: h.instance, qty: h.qty }));
    const summary: string[] = routine ? ['A practiced fire, every herb in its time'] : [];
    const bad = routine ? 0 : badDrops(s);
    const dropped = (i: number): boolean => (routine ? true : s.drops[i] === 'ok');
    if (s.blowout && !routine) {
      effects.push(
        { kind: 'setback', setback: 'injury', amount: 1, cause: 'a cauldron blowout' },
        { kind: 'spirit_stones', delta: -BLOWOUT_REPAIR },
      );
      summary.push('The cauldron blew out: herbs lost, hands burned, the shed needs repair.');
      return { kind: 'pill_refining', grade, score: 0, catastrophic: true, effects, summary };
    }
    const rng = Rng.fromState(s.rng).fork('output');
    const qty = s.aborted && !routine ? 0 : Math.round(rng.range(recipe.outputQty) * GRADE_YIELD[grade] * s.vessel * s.yieldMult);
    const qualityIndex = Math.max(0, QUALITY_TIERS.indexOf(GRADE_QUALITY[grade]) - bad);
    const quality = QUALITY_TIERS[qualityIndex] ?? 'cracked';
    const pill = content.items.get(recipe.output);
    const dose = pill.kind === 'pill' ? pill.toxicity * GRADE_TOXICITY[grade] : 0;
    const flaws: HiddenFlaw[] = [];
    s.phases.forEach((phase, i) => {
      if (phase.dropHerb === null || !dropped(i)) return;
      const herb = s.herbs[phase.dropHerb];
      const inst = herb ? run.inventory.items.find((x) => x.id === herb.instance) : undefined;
      for (const flaw of inst?.flaws ?? []) {
        const pass = pillFlaw(flaw, dose);
        if (pass && !flaws.some((f) => f.kind === pass.kind)) flaws.push(pass);
      }
    });
    const potency = (QUALITY_POTENCY[quality] ?? 1) * (flaws.some((f) => f.kind === 'rotten_binder') ? 0.5 : 1);
    const refined: PillRefinement = { quality, grade, potency, toxicity: GRADE_TOXICITY[grade] };
    if (qty > 0) effects.push({ kind: 'give_item', item: recipe.output, qty, source: 'crafted', flaws, refined });
    effects.push({ kind: 'skill_xp', skill: 'alchemy', amount: ALCHEMY_XP[grade] });
    summary.push(qty > 0 ? `${qty} × ${pill.name} (${quality.replace('_', ' ')})` : 'Nothing worth keeping came out of the cauldron.');
    if (bad > 0) summary.push(`${bad} herb${bad === 1 ? '' : 's'} wasted or missed`);
    return { kind: 'pill_refining', grade, score, catastrophic: false, effects, summary };
  },
};

function withDrop(drops: readonly DropState[], i: number, d: DropState): readonly DropState[] {
  const out = drops.slice();
  out[i] = d;
  return out;
}

export function badDrops(s: PillRefiningState): number {
  return s.drops.filter((d) => d === 'wasted' || d === 'missed').length;
}

function refiningScore(s: PillRefiningState): number {
  if (s.blowout || s.aborted) return 0;
  return clamp01(1 - s.dross / s.maxDross - DROP_PENALTY * badDrops(s));
}

/** How a herb's flaw survives into the pills it went into (docs/04 §4.3), or null. */
const PILL_FLAWS: Partial<Record<HiddenFlawKind, (dose: number) => readonly Effect[]>> = {
  heavy_metal: (dose) => (dose > 0 ? [{ kind: 'setback', setback: 'pill_toxicity', amount: Math.round(dose), cause: 'heavy metal in the pill' }] : []),
  rotten_binder: () => [{ kind: 'setback', setback: 'impure_foundation', amount: 5, cause: 'a rotten binder' }],
  fire_poison: () => [
    { kind: 'chance', chance: 0.5, effects: [{ kind: 'setback', setback: 'qi_deviation', amount: 1, cause: 'fire poison in the pill' }] },
  ],
};

export function pillFlaw(herbFlaw: HiddenFlaw, dose: number): HiddenFlaw | null {
  const consequences = PILL_FLAWS[herbFlaw.kind];
  return consequences ? { ...herbFlaw, consequences: [...consequences(dose)] } : null;
}
