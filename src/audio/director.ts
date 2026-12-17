/**
 * @module audio/director
 * Turns DomainEvents into sound (docs/02 §10): asks `score/cues.ts` what each
 * event plays, renders the patches (cached per note) and schedules them on the
 * engine. While exploring it also keeps a sparse ambient guzheng line in the
 * slot's mode. Phrasing uses a presentation PRNG seeded from the run seed and
 * the slot (docs/02 §10.3), so a run sounds the same twice; it never touches
 * the sim's RNG.
 */
import { fnv1a32 } from '../core/rng/hash.ts';
import type { DomainEvent, TimeSlot } from '../core/schema/index.ts';
import type { AudioEngine } from './engine.ts';
import { renderBowl } from './patches/gong.ts';
import { renderPluck } from './patches/guzheng.ts';
import { ambientPhrase, cuesFor, presentationRng, type Cue } from './score/cues.ts';
import { midiToHz } from './score/pentatonic.ts';

export interface AudioDirector {
  /** Plays the cues for freshly dispatched events. */
  handle(events: readonly DomainEvent[], slot: TimeSlot): void;
  /** Starts or stops the ambient line (on while exploring). */
  ambience(on: boolean, slot: TimeSlot): void;
  /** Re-seeds the phrasing for a run seed and slot index. */
  reseed(seed: string, slot: number): void;
  dispose(): void;
}

const PLUCK_SECONDS = 2.4;
const BOWL_SECONDS = 6;

export function createAudioDirector(engine: AudioEngine): AudioDirector {
  const cache = new Map<string, Float32Array>();
  let rand = presentationRng(1);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let ambientSlot: TimeSlot = 'dawn';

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

  const play = (cues: readonly Cue[]) => {
    if (engine.status().state !== 'running') return;
    for (const cue of cues) {
      engine.play(render(cue), { delay: cue.delay, gain: cue.gain, pan: cue.pan ?? 0, reverb: cue.patch === 'bowl' ? 0.5 : 0.35 });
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

  return {
    handle(events, slot) {
      for (const e of events) play(cuesFor(e, slot, rand));
    },
    ambience(on, slot) {
      ambientSlot = slot;
      if (!on) return stop();
      if (timer === null) timer = setTimeout(tick, 2500);
    },
    reseed(seed, slot) {
      rand = presentationRng(fnv1a32(`${seed}:${slot}`));
    },
    dispose() {
      stop();
      cache.clear();
    },
  };
}
