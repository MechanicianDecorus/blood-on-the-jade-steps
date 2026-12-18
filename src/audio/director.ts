/**
 * @module audio/director
 * Turns DomainEvents into sound (docs/02 §10): asks `score/cues.ts` what each
 * event plays, renders the patches (cached per note) and schedules them on the
 * engine. While exploring it also keeps a sparse ambient guzheng line in the
 * slot's mode. Phrasing uses a presentation PRNG seeded from the run seed and
 * the slot (docs/02 §10.3), so a run sounds the same twice; it never touches
 * the sim's RNG.
 *
 * In a minigame session (docs/08 M4) `craft()` plays the cues
 * `score/minigame.ts` derives from each perceived frame (crackle, hiss,
 * blowout, breath chime, bamboo ticks).
 *
 * In battle (docs/08 M3) a dispatch's BattleEvents are scored as one batch by
 * `score/battle.ts` (parry clang, Qi burst, talisman ignition, impacts, timed
 * to the stage's beats) and the ambient line gives way to a war drum whose
 * pulse follows the battle's tension.
 */
import { fnv1a32 } from '../core/rng/hash.ts';
import type { BattleEvent, DomainEvent, TimeSlot } from '../core/schema/index.ts';
import type { AudioEngine } from './engine.ts';
import { renderCraft, type CraftPatch } from './patches/craft.ts';
import { renderBowl } from './patches/gong.ts';
import { renderPluck } from './patches/guzheng.ts';
import { renderStrike, type StrikePatch } from './patches/strike.ts';
import { battleCues, drumPulse, type BattleSoundContext, type StrikeCue } from './score/battle.ts';
import { ambientPhrase, cuesFor, presentationRng, type Cue } from './score/cues.ts';
import type { CraftCue } from './score/minigame.ts';
import { midiToHz } from './score/pentatonic.ts';

export interface AudioDirector {
  /** Plays the cues for freshly dispatched events (`battle` scores their blows). */
  handle(events: readonly DomainEvent[], slot: TimeSlot, battle?: BattleSoundContext | null): void;
  /** Starts or stops the ambient line (on while exploring). */
  ambience(on: boolean, slot: TimeSlot): void;
  /** Runs the battle drum at a tension 0–1, or stops it (null). */
  score(tension: number | null): void;
  /** Plays a minigame frame's craft cues. */
  craft(cues: readonly CraftCue[]): void;
  /** Re-seeds the phrasing for a run seed and slot index. */
  reseed(seed: string, slot: number): void;
  dispose(): void;
}

const PLUCK_SECONDS = 2.4;
const BOWL_SECONDS = 6;
/** The drum waits this long after a battle starts, under the opening gong. */
const DRUM_LEAD_IN_MS = 1400;

export function createAudioDirector(engine: AudioEngine): AudioDirector {
  const cache = new Map<string, Float32Array>();
  let rand = presentationRng(1);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ambientSlot: TimeSlot = 'dawn';
  let drum: ReturnType<typeof setTimeout> | null = null;
  let tension = 0;
  let beat = 0;

  const render = (cue: Cue): Float32Array => {
    const sr = engine.sampleRate();
    const key = `${cue.patch}:${cue.midi}:${cue.bend ?? 0}:${cue.brightness ?? 0.7}:${sr}`;
    let samples = cache.get(key);
    if (!samples) {
      samples =
        cue.patch === 'bowl'
          ? renderBowl({ freq: midiToHz(cue.midi), sampleRate: sr, seconds: BOWL_SECONDS })
          : renderPluck({
              freq: midiToHz(cue.midi),
              sampleRate: sr,
              seconds: PLUCK_SECONDS,
              bend: cue.bend ?? 0,
              brightness: cue.brightness ?? 0.7,
              seed: cue.midi,
            });
      cache.set(key, samples);
    }
    return samples;
  };

  const strike = (patch: StrikePatch, pitch: number): Float32Array => {
    const sr = engine.sampleRate();
    // Pitch is quantised so a flurry of slightly different blows shares buffers.
    const q = Math.round(pitch * 50) / 50;
    const key = `strike:${patch}:${q}:${sr}`;
    let samples = cache.get(key);
    if (!samples) {
      samples = renderStrike({ patch, sampleRate: sr, pitch: q });
      cache.set(key, samples);
    }
    return samples;
  };

  const craft = (patch: CraftPatch, pitch: number): Float32Array => {
    const sr = engine.sampleRate();
    const q = Math.round(pitch * 50) / 50;
    const key = `craft:${patch}:${q}:${sr}`;
    let samples = cache.get(key);
    if (!samples) {
      samples = renderCraft({ patch, sampleRate: sr, pitch: q });
      cache.set(key, samples);
    }
    return samples;
  };

  const running = () => engine.status().state === 'running';

  const play = (cues: readonly Cue[]) => {
    if (!running()) return;
    for (const cue of cues) {
      engine.play(render(cue), { delay: cue.delay, gain: cue.gain, pan: cue.pan ?? 0, reverb: cue.patch === 'bowl' ? 0.5 : 0.35 });
    }
  };

  const playStrikes = (cues: readonly StrikeCue[]) => {
    if (!running()) return;
    for (const cue of cues) {
      engine.play(strike(cue.patch, cue.pitch), { delay: cue.delay, gain: cue.gain, pan: cue.pan, reverb: cue.patch === 'clang' ? 0.45 : 0.18 });
    }
  };

  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const tick = () => {
    const { cues, rest } = ambientPhrase(ambientSlot, rand);
    play(cues);
    timer = setTimeout(tick, rest * 1000);
  };

  const pulse = () => {
    const p = drumPulse(tension);
    if (running()) {
      // Every fourth beat is accented; when desperate a ghost note follows each beat.
      const accent = beat % 4 === 0;
      engine.play(strike('drum', p.pitch), { gain: p.gain * (accent ? 1.15 : 0.85), reverb: 0.22 });
      if (p.double) engine.play(strike('drum', p.pitch * 1.12), { delay: p.interval * 0.5, gain: p.gain * 0.45, reverb: 0.22 });
    }
    beat++;
    drum = setTimeout(pulse, p.interval * 1000);
  };

  const stopDrum = () => {
    if (drum !== null) clearTimeout(drum);
    drum = null;
  };

  return {
    handle(events, slot, battle) {
      const blows: BattleEvent[] = [];
      for (const e of events) {
        if (e.type === 'battle') blows.push(e.event);
        else play(cuesFor(e, slot, rand));
      }
      if (blows.length > 0 && battle) playStrikes(battleCues(blows, battle));
    },
    ambience(on, slot) {
      ambientSlot = slot;
      if (!on) return stop();
      if (timer === null) timer = setTimeout(tick, 2500);
    },
    score(t) {
      if (t === null) return stopDrum();
      tension = Math.min(1, Math.max(0, t));
      if (drum === null) {
        beat = 0;
        drum = setTimeout(pulse, DRUM_LEAD_IN_MS);
      }
    },
    craft(cues) {
      if (!running()) return;
      for (const c of cues) engine.play(craft(c.patch, c.pitch), { gain: c.gain, pan: c.pan ?? 0, reverb: c.patch === 'chime' ? 0.45 : 0.15 });
    },
    reseed(seed, slot) {
      rand = presentationRng(fnv1a32(`${seed}:${slot}`));
    },
    dispose() {
      stop();
      stopDrum();
      cache.clear();
    },
  };
}
