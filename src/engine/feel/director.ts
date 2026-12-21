/**
 * @module engine/feel/director
 * Plays choreographed beats on the hit-stop clock (docs/08 M3 feel v1). The
 * battle scene enqueues a batch, ticks the director every frame with real
 * seconds, and reads per-actor overrides (the animation playing over the
 * resting pose, a lunge, a shudder, a fade) plus the stage-wide trauma, red
 * vignette and camera cue. Beats that fire are returned so the caller can
 * spawn sparks and number pops. Plain data, no three.js: Vitest drives it.
 */
import type { CombatantId } from '../../core/schema/index.ts';
import type { Beat, BeatAnim, ShotCue } from './beats.ts';
import { advanceFeelClock, createFeelClock, hitStop, type FeelClock } from './clock.ts';
import { addTrauma, decayTrauma } from './trauma.ts';

/** Red vignette fade per second. */
const VIGNETTE_DECAY = 1.1;
/** A batch never waits longer than this behind the one before it. */
const MAX_BACKLOG = 1.2;

interface Timed<T> {
  readonly start: number;
  readonly value: T;
}

export interface StageDirector {
  readonly clock: FeelClock;
  queue: { at: number; beat: Beat }[];
  trauma: number;
  vignette: number;
  anims: Map<CombatantId, Timed<{ anim: BeatAnim; seconds: number; lunge: number }>>;
  shudders: Map<CombatantId, Timed<number>>;
  fades: Map<CombatantId, number>;
  shot: { shot: ShotCue; until: number; focus: CombatantId } | null;
  /** Clock time the last enqueued batch finishes. */
  busyUntil: number;
  /** Accessibility scales (engine/settings.ts `feelScales`): hit-stop length and the backlash vignette. */
  scales: { hitStop: number; vignette: number };
}

export function createStageDirector(): StageDirector {
  return {
    clock: createFeelClock(),
    queue: [],
    trauma: 0,
    vignette: 0,
    anims: new Map(),
    shudders: new Map(),
    fades: new Map(),
    shot: null,
    busyUntil: 0,
    scales: { hitStop: 1, vignette: 1 },
  };
}

/** Schedules a batch after whatever is still playing (but never far behind). */
export function enqueueBeats(d: StageDirector, beats: readonly Beat[], length: number): void {
  const now = d.clock.time;
  const start = Math.max(now, Math.min(d.busyUntil, now + MAX_BACKLOG));
  for (const beat of beats) d.queue.push({ at: start + beat.at, beat });
  d.queue.sort((a, b) => a.at - b.at);
  d.busyUntil = start + length;
}

/** Drops everything pending (a new battle, or a scene that was hidden). */
export function resetStage(d: StageDirector): void {
  d.queue = [];
  d.anims.clear();
  d.shudders.clear();
  d.fades.clear();
  d.shot = null;
  d.trauma = 0;
  d.vignette = 0;
  d.busyUntil = d.clock.time;
}

/** Advances by real seconds; returns the beats that fired this tick. */
export function tickStage(d: StageDirector, real: number): Beat[] {
  const scaled = advanceFeelClock(d.clock, real);
  const now = d.clock.time;
  d.trauma = decayTrauma(d.trauma, scaled);
  d.vignette = Math.max(0, d.vignette - VIGNETTE_DECAY * real);
  const fired: Beat[] = [];
  while (d.queue.length > 0 && (d.queue[0]?.at ?? Infinity) <= now) {
    const next = d.queue.shift();
    if (!next) break;
    const b = next.beat;
    fired.push(b);
    switch (b.kind) {
      case 'anim':
        d.anims.set(b.actor, { start: next.at, value: { anim: b.anim, seconds: b.seconds, lunge: b.lunge } });
        break;
      case 'hitstop':
        // Reduced motion halves the stop; it never drops to 0, so the blow still reads.
        hitStop(d.clock, b.ms * Math.max(0.1, d.scales.hitStop));
        break;
      case 'trauma':
        d.trauma = addTrauma(d.trauma, b.amount);
        break;
      case 'shudder':
        d.shudders.set(b.target, { start: next.at, value: b.seconds });
        break;
      case 'vignette':
        d.vignette = Math.max(d.vignette, b.amount * d.scales.vignette);
        break;
      case 'fade':
        d.fades.set(b.target, next.at);
        break;
      case 'shot':
        d.shot = { shot: b.shot, until: next.at + b.seconds, focus: b.focus };
        break;
      case 'sparks':
      case 'pop':
        break;
    }
  }
  for (const [id, a] of d.anims) if (now - a.start >= a.value.seconds) d.anims.delete(id);
  for (const [id, s] of d.shudders) if (now - s.start >= s.value) d.shudders.delete(id);
  if (d.shot && now >= d.shot.until) d.shot = null;
  return fired;
}

export interface ActorOverride {
  /** Animation over the resting pose and its progress 0–1, or null. */
  readonly anim: BeatAnim | null;
  readonly progress: number;
  /** Lateral offset in world units (lunge forward, knock back, shudder). */
  readonly dx: number;
  /** 1 = solid, 0 = gone. */
  readonly opacity: number;
  /** 0–1 white-hot flash at the moment a blow lands. */
  readonly flash: number;
}

const LUNGE = 0.9;
const KNOCKBACK = 0.16;
const FADE_SECONDS = 0.6;

export function actorOverride(d: StageDirector, id: CombatantId, facing: 1 | -1): ActorOverride {
  const now = d.clock.time;
  const a = d.anims.get(id);
  const progress = a ? Math.min(1, (now - a.start) / Math.max(0.01, a.value.seconds)) : 0;
  let dx = 0;
  let flash = 0;
  if (a?.value.anim === 'attack' && a.value.lunge !== 0) {
    // Out fast, a beat at full stretch, home again.
    const p = progress;
    const reach = p < 0.3 ? p / 0.3 : p < 0.55 ? 1 : 1 - (p - 0.55) / 0.45;
    dx += a.value.lunge * LUNGE * reach * reach * (3 - 2 * reach);
  }
  if (a?.value.anim === 'hurt') {
    dx -= facing * KNOCKBACK * (1 - progress);
    flash = Math.max(0, 1 - progress * 3);
  }
  const s = d.shudders.get(id);
  if (s) {
    const t = now - s.start;
    dx += Math.sin(t * 95) * 0.07 * Math.max(0, 1 - t / s.value);
  }
  const fadeAt = d.fades.get(id);
  const opacity = fadeAt === undefined ? 1 : Math.max(0, 1 - (now - fadeAt) / FADE_SECONDS);
  return { anim: a?.value.anim ?? null, progress, dx, opacity, flash };
}
