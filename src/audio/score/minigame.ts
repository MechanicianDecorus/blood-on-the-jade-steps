/**
 * @module audio/score/minigame
 * What a minigame session sounds like (docs/02 §10, docs/08 M4): a pure map
 * from one perceived session frame to the next onto craft cues. Only
 * perceived changes make sound, so audio never betrays a hidden flaw.
 *
 *   qi gathering     a harmonious breath chimes (inhale bright, exhale low);
 *                    a discordant one knocks; backlash bursts
 *   body tempering   each judged form knocks (perfect brightest); a tear snaps
 *   pill refining    the fire crackles with the heat; a clean drop hisses, a
 *                    wasted one hisses low; a blowout roars
 *   meridian         each move ticks up the scale, a take-back ticks down, a
 *                    crack crackles; a closed circuit chimes
 *   scripture        each brushed glyph ticks, a mistake knocks low, a
 *                    marked verse and a solved lattice chime
 */
import type { PerceivedSession } from '../../core/scrutiny/perceiveMinigame.ts';
import type { CraftPatch } from '../patches/craft.ts';

export interface CraftCue {
  readonly patch: CraftPatch;
  readonly pitch: number;
  readonly gain: number;
  readonly pan?: number;
}

/** The cauldron crackles every this many ticks while the fire burns. */
export const CRACKLE_EVERY = 24;

const cue = (patch: CraftPatch, pitch: number, gain: number, pan = 0): CraftCue => ({ patch, pitch, gain, pan });

export function minigameCues(prev: PerceivedSession | null, next: PerceivedSession): CraftCue[] {
  const out: CraftCue[] = [];
  const same = prev !== null && prev.kind === next.kind ? prev : null;
  switch (next.kind) {
    case 'qi_gathering': {
      const p = same?.kind === 'qi_gathering' ? same : null;
      const b = next.lastBreath;
      if (b && b.tick !== p?.lastBreath?.tick) {
        if (b.harmonious) out.push(cue('chime', b.kind === 'press' ? 1 : 0.75, 0.32));
        else out.push(cue('tick', 0.55, 0.3));
      }
      if (next.catastrophic && !p?.catastrophic) out.push(cue('blowout', 0.8, 0.7));
      break;
    }
    case 'body_tempering': {
      const p = same?.kind === 'body_tempering' ? same : null;
      const j = next.lastJudged;
      if (j && (j.tick !== p?.lastJudged?.tick || j.prompt !== p?.lastJudged?.prompt)) {
        if (j.judgement === 'perfect') out.push(cue('tick', 1.3, 0.5));
        else if (j.judgement === 'good') out.push(cue('tick', 1, 0.42));
        else if (j.judgement === 'miss') out.push(cue('tick', 0.5, 0.3));
      }
      if (next.tears > (p?.tears ?? 0)) out.push(cue('crackle', 0.6, 0.6));
      break;
    }
    case 'pill_refining': {
      const p = same?.kind === 'pill_refining' ? same : null;
      if (next.blowout && !p?.blowout) out.push(cue('blowout', 1, 0.85));
      next.drops.forEach((d, i) => {
        const was = p?.drops[i];
        if (was === d) return;
        if (d === 'ok') out.push(cue('hiss', 1, 0.5));
        else if (d === 'wasted') out.push(cue('hiss', 0.7, 0.35));
      });
      if (!next.blowout && next.gauge > 0 && next.tick % CRACKLE_EVERY === 0 && next.tick !== p?.tick) {
        // Crackle density follows the heat (docs/02 §10.2: Poisson clicks, density ∝ heat);
        // over the phase's band the cauldron hisses, louder the further over.
        out.push(cue('crackle', 0.8 + next.gauge / 2500, 0.12 + 0.3 * Math.min(1, next.gauge / 900), -0.2));
        const over = next.gauge - (next.phases[next.phase]?.band[1] ?? Infinity);
        if (over > 0) out.push(cue('hiss', 1.25, Math.min(0.45, 0.1 + over / 400), 0.2));
      }
      break;
    }
    case 'meridian_circulation': {
      const p = same?.kind === 'meridian_circulation' ? same : null;
      const was = p?.route.length ?? 1;
      if (next.route.length > was) out.push(cue('tick', 1 + 0.04 * Math.min(12, next.route.length), 0.4));
      else if (next.route.length < was) out.push(cue('tick', 0.7, 0.3));
      if (next.cracks.length > (p?.cracks.length ?? 0)) out.push(cue('crackle', 1.2, 0.5));
      if (next.outcome === 'success' && p?.outcome !== 'success') out.push(cue('chime', 1, 0.45));
      else if (next.outcome === 'failed' && p?.outcome !== 'failed') out.push(cue('tick', 0.45, 0.35));
      break;
    }
    case 'scripture_study': {
      const p = same?.kind === 'scripture_study' ? same : null;
      const filled = (v: typeof next | null) => (v ? v.cells.filter((c) => c !== null).length : 0);
      if (p && filled(next) > filled(p)) out.push(cue('tick', 1.15, 0.35));
      if (next.mistakes > (p?.mistakes ?? 0)) out.push(cue('tick', 0.5, 0.35));
      if (next.marked !== null && p?.marked === null) out.push(cue('chime', 0.84, 0.4));
      if (next.outcome === 'solved' && p?.outcome !== 'solved') out.push(cue('chime', 1.12, 0.45));
      break;
    }
  }
  return out;
}
