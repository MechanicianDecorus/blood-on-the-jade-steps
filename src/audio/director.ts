/**
 * @module audio/director
 * Turns DomainEvents and the sound scene into sound (docs/02 §10): asks the
 * pure score modules what to play and hands the rendered buffers
 * (`voices.ts`) to the engine.
 *
 * - Events: `score/cues.ts` (slot gong, breakthrough bell cluster, scrutiny,
 *   the living sect…) and, in battle, `score/battle.ts` for a dispatch's blows
 *   (parry clang, Qi burst, talisman, impacts, the phantom tell), timed to the
 *   stage's beats.
 * - The score: `scoreLoop.ts` plays the arrangement the tension director
 *   chose (`score/tension.ts`), phrasing with a presentation PRNG seeded from
 *   the run seed and slot (docs/02 §10.3); it never touches the sim's RNG.
 * - Afflictions: `layers.ts` (heartbeat, detune walk, whisper, toxicity).
 * - Minigames: `craft()` plays the cues `score/minigame.ts` derives per frame.
 * - Foley and UI: footsteps by terrain, the bamboo click, the scroll unfurl.
 */
import { fnv1a32 } from '../core/rng/hash.ts';
import type { BattleEvent, DomainEvent, TerrainKind, TimeSlot } from '../core/schema/index.ts';
import type { AudioEngine } from './engine.ts';
import { createLayerPlayer } from './layers.ts';
import { createScoreLoop } from './scoreLoop.ts';
import type { AfflictionLayers } from './score/afflictions.ts';
import { battleCues, type BattleSoundContext, type StrikeCue } from './score/battle.ts';
import { scoreRng } from './score/compose.ts';
import { cuesFor, presentationRng, type Cue } from './score/cues.ts';
import type { CraftCue } from './score/minigame.ts';
import type { Arrangement } from './score/tension.ts';
import { STEP_RECIPES } from './patches/foley.ts';
import { createVoiceBank } from './voices.ts';

/** What should be sounding now: the score's arrangement and the affliction layers. */
export interface SoundScene {
  readonly arrangement: Arrangement | null;
  /** Battle intensity 0–1 (the drums' ghost notes). */
  readonly intensity: number;
  readonly layers: AfflictionLayers;
}

export type UiSound = 'click' | 'unfurl';

export interface AudioDirector {
  /** Plays the cues for freshly dispatched events (`battle` scores their blows). */
  handle(events: readonly DomainEvent[], slot: TimeSlot, battle?: BattleSoundContext | null): void;
  /** Sets the score and the affliction layers. Idempotent: call on every change. */
  setScene(scene: SoundScene): void;
  /** Plays a minigame frame's craft cues. */
  craft(cues: readonly CraftCue[]): void;
  ui(sound: UiSound): void;
  footstep(terrain: TerrainKind): void;
  /** Re-seeds the phrasing for a run seed and slot index. */
  reseed(seed: string, slot: number): void;
  /** Re-applies what needs a running context (call once unlocked). */
  resume(): void;
  /** Phrases the score has begun (diagnostics). */
  phrases(): number;
  dispose(): void;
}

const STRIKE_REVERB: Readonly<Record<StrikeCue['patch'], number>> = { clang: 0.45, qi: 0.18, ignite: 0.18, impact: 0.18, drum: 0.22, tell: 0.65 };

export function createAudioDirector(engine: AudioEngine): AudioDirector {
  const bank = createVoiceBank(() => engine.sampleRate());
  const loop = createScoreLoop(engine, bank);
  const layers = createLayerPlayer(engine, bank);
  loop.detune(layers.cents);
  let rand = presentationRng(1);
  let foot = 0;
  let scene: SoundScene | null = null;

  const running = () => engine.status().state === 'running';

  const play = (cues: readonly Cue[]) => {
    if (!running()) return;
    for (const cue of cues) engine.play(bank.cue(cue), { delay: cue.delay, gain: cue.gain, pan: cue.pan ?? 0, reverb: cue.patch === 'bowl' ? 0.5 : 0.35 });
  };

  const playStrikes = (cues: readonly StrikeCue[]) => {
    if (!running()) return;
    for (const cue of cues) {
      const samples = cue.patch === 'tell' ? bank.tell() : bank.strike(cue.patch, cue.pitch);
      engine.play(samples, { delay: cue.delay, gain: cue.gain, pan: cue.pan, reverb: STRIKE_REVERB[cue.patch] });
    }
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
    setScene(next) {
      scene = next;
      loop.set(next.arrangement, next.intensity);
      layers.set(next.layers);
    },
    craft(cues) {
      if (!running()) return;
      for (const c of cues) engine.play(bank.craft(c.patch, c.pitch), { gain: c.gain, pan: c.pan ?? 0, reverb: c.patch === 'chime' ? 0.45 : 0.15 });
    },
    ui(sound) {
      if (!running()) return;
      if (sound === 'click') engine.play(bank.foley('click'), { gain: 0.22, reverb: 0.12 });
      else engine.play(bank.foley('unfurl'), { gain: 0.3, reverb: 0.25 });
    },
    footstep(terrain) {
      const recipe = STEP_RECIPES[terrain];
      if (!running() || !recipe) return;
      const samples = bank.step(terrain, foot);
      if (samples) engine.play(samples, { gain: 0.2, pan: foot % 2 ? 0.08 : -0.08, reverb: 0.12 });
      foot++;
    },
    reseed(seed, slot) {
      // The cue table's own stream, apart from the score's so the two never phrase alike.
      rand = presentationRng(fnv1a32(`${seed}:${slot}:cues`));
      loop.reseed(scoreRng(seed, slot));
    },
    resume() {
      layers.resume();
      if (scene) loop.set(scene.arrangement, scene.intensity);
    },
    phrases: () => loop.phrases(),
    dispose() {
      loop.stop();
      layers.stop();
      bank.clear();
    },
  };
}
