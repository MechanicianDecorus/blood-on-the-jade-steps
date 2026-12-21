/**
 * @module audio/layers
 * The affliction soundscape at runtime (docs/02 §10.4, docs/08 M8): turns the
 * pure `score/afflictions.ts` layers into sound on the ambience bus and the
 * master chain.
 *
 *   heartbeat  a timer at the stage's tempo plays the two-thump beat
 *   detune     a slow random walk (one step a second) the score reads as it
 *              books notes
 *   whisper    the formant drone loops, panned by a slow LFO
 *   toxicity   the engine's master low-pass and tinnitus
 *
 * The phantom tell lives with the battle cues (`score/battle.ts`), not here.
 * Presentation randomness only (its own PRNG, never the sim's).
 */
import type { AudioEngine, LoopHandle } from './engine.ts';
import { detuneStep, NO_LAYERS, type AfflictionLayers } from './score/afflictions.ts';
import { presentationRng } from './score/cues.ts';
import type { VoiceBank } from './voices.ts';

const WALK_MS = 1000;
const WHISPER_PAN = { rate: 0.045, depth: 0.75 } as const;

export interface LayerPlayer {
  set(layers: AfflictionLayers): void;
  /** The current detune in cents (0 without Qi Deviation 3). */
  cents(): number;
  /** Re-applies layers that need a running context (after unlock). */
  resume(): void;
  stop(): void;
}

export function createLayerPlayer(engine: AudioEngine, bank: VoiceBank): LayerPlayer {
  let layers: AfflictionLayers = NO_LAYERS;
  let heart: ReturnType<typeof setTimeout> | null = null;
  let walk: ReturnType<typeof setTimeout> | null = null;
  let whisper: LoopHandle | null = null;
  let cents = 0;
  const rand = presentationRng(0x9e3779b9);
  const running = () => engine.status().state === 'running';

  const beat = () => {
    const hb = layers.heartbeat;
    if (!hb) {
      heart = null;
      return;
    }
    if (running()) engine.play(bank.foley('heartbeat'), { gain: hb.gain, bus: 'ambience', reverb: 0.12 });
    heart = setTimeout(beat, 60000 / hb.bpm);
  };

  const step = () => {
    const d = layers.detune;
    if (!d) {
      walk = null;
      cents = 0;
      return;
    }
    cents = detuneStep(cents, rand, d.cents);
    walk = setTimeout(step, WALK_MS);
  };

  const syncWhisper = () => {
    const w = layers.whisper;
    if (!w) {
      whisper?.stop(1.5);
      whisper = null;
      return;
    }
    if (whisper) whisper.setGain(w.gain, 1.5);
    else if (running()) whisper = engine.loop(bank.whisper(), { gain: w.gain, bus: 'ambience', reverb: 0.55, panLfo: WHISPER_PAN, fade: 3 });
  };

  const apply = () => {
    if (layers.heartbeat && heart === null) heart = setTimeout(beat, 300);
    if (layers.detune && walk === null) walk = setTimeout(step, WALK_MS);
    if (!layers.detune) cents = 0;
    syncWhisper();
    engine.setToxicity(layers.toxicity);
  };

  return {
    set(next) {
      layers = next;
      apply();
    },
    cents: () => cents,
    resume() {
      apply();
    },
    stop() {
      if (heart !== null) clearTimeout(heart);
      if (walk !== null) clearTimeout(walk);
      heart = null;
      walk = null;
      whisper?.stop(0.3);
      whisper = null;
      cents = 0;
    },
  };
}
