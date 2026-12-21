/**
 * @module audio/voices
 * The render cache between the pure patches and the engine (docs/02 §10):
 * every buffer the director plays is rendered once per pitch (quantised) and
 * sample rate, then reused. Rendering is pure DSP on the main thread, so the
 * keys are coarse enough that a battle or a phrase reuses what it already has.
 */
import type { TerrainKind } from '../core/schema/index.ts';
import { renderCraft, type CraftPatch } from './patches/craft.ts';
import { renderDizi } from './patches/dizi.ts';
import { renderDrone } from './patches/drone.ts';
import { renderDrum } from './patches/drum.ts';
import { reversed } from './patches/dsp.ts';
import { renderFoley, renderStep, renderWhisper, STEP_RECIPES, type FoleyPatch } from './patches/foley.ts';
import { renderBowl, renderTell } from './patches/gong.ts';
import { renderPluck, renderTremolo } from './patches/guzheng.ts';
import { renderStrike, type StrikePatch } from './patches/strike.ts';
import type { ScoreEvent } from './score/compose.ts';
import type { Cue } from './score/cues.ts';
import { midiToHz } from './score/pentatonic.ts';

const PLUCK_SECONDS = 2.4;
const BOWL_SECONDS = 6;
const BELL_SECONDS = 4.5;

export interface VoiceBank {
  /** A cue-table note (guzheng or bowl). */
  cue(cue: Cue): Float32Array;
  /** A score event's buffer; held voices (dizi, drone) are rendered to their own length or loop. */
  score(e: ScoreEvent): Float32Array;
  strike(patch: StrikePatch, pitch: number): Float32Array;
  tell(): Float32Array;
  craft(patch: CraftPatch, pitch: number): Float32Array;
  foley(patch: FoleyPatch, seed?: number): Float32Array;
  /** A footstep, or null where nothing answers a foot (walls, the void). */
  step(terrain: TerrainKind, foot: number): Float32Array | null;
  whisper(): Float32Array;
  clear(): void;
}

export function createVoiceBank(sampleRate: () => number): VoiceBank {
  const cache = new Map<string, Float32Array>();
  const memo = (key: string, make: (sr: number) => Float32Array): Float32Array => {
    const sr = sampleRate();
    const k = `${key}@${sr}`;
    let x = cache.get(k);
    if (!x) {
      x = make(sr);
      cache.set(k, x);
    }
    return x;
  };
  const q = (x: number, steps = 50) => Math.round(x * steps) / steps;
  /** Lengths round up to a quarter second so a phrase reuses its renders. */
  const len = (s: number) => Math.max(0.25, Math.ceil(s * 4) / 4);

  return {
    cue(cue) {
      const bend = cue.bend ?? 0;
      const bright = cue.brightness ?? 0.7;
      return memo(`cue:${cue.patch}:${cue.midi}:${bend}:${bright}`, (sr) =>
        cue.patch === 'bowl'
          ? renderBowl({ freq: midiToHz(cue.midi), sampleRate: sr, seconds: BOWL_SECONDS })
          : renderPluck({ freq: midiToHz(cue.midi), sampleRate: sr, seconds: PLUCK_SECONDS, bend, brightness: bright, seed: cue.midi }),
      );
    },
    score(e) {
      switch (e.voice) {
        case 'guzheng': {
          // A pressed note is plucked `bend` below and pressed up to its pitch.
          const bend = e.bend ?? 0;
          return memo(`g:${e.midi}:${bend}`, (sr) =>
            renderPluck({ freq: midiToHz(e.midi - bend), sampleRate: sr, seconds: PLUCK_SECONDS, bend, brightness: 0.72, seed: e.midi }),
          );
        }
        case 'tremolo':
          return memo(`trem:${e.midi}:${len(e.length)}`, (sr) => renderTremolo({ freq: midiToHz(e.midi), sampleRate: sr, seconds: len(e.length) + 0.3, seed: e.midi }));
        case 'dizi':
          return memo(`dizi:${e.midi}:${len(e.length)}`, (sr) => renderDizi({ freq: midiToHz(e.midi), sampleRate: sr, seconds: len(e.length), seed: e.midi }));
        case 'drum':
          return memo(`drum:${e.accent ? 1 : 0}`, (sr) => renderDrum({ sampleRate: sr, pitch: e.accent ? 0.92 : 1.06, click: e.accent ? 0.7 : 0.45 }));
        case 'drone':
          return memo(`drone:${e.midi}`, (sr) => renderDrone({ freq: midiToHz(e.midi), sampleRate: sr }));
        case 'bell':
          return memo(`bell:${e.midi}`, (sr) => renderBowl({ freq: midiToHz(e.midi), sampleRate: sr, seconds: BELL_SECONDS, hardness: 0.45 }));
        case 'reverse_guzheng':
          return memo(`rev:${e.midi}:${len(e.length)}`, (sr) => reversed(renderPluck({ freq: midiToHz(e.midi), sampleRate: sr, seconds: len(e.length), brightness: 0.6, seed: e.midi + 3 })));
      }
    },
    strike(patch, pitch) {
      const p = q(pitch);
      return memo(`strike:${patch}:${p}`, (sr) => renderStrike({ patch, sampleRate: sr, pitch: p }));
    },
    tell() {
      return memo('tell', renderTell);
    },
    craft(patch, pitch) {
      const p = q(pitch);
      return memo(`craft:${patch}:${p}`, (sr) => renderCraft({ patch, sampleRate: sr, pitch: p }));
    },
    foley(patch, seed = 1) {
      return memo(`foley:${patch}:${seed}`, (sr) => renderFoley(patch, sr, seed));
    },
    step(terrain, foot) {
      const recipe = STEP_RECIPES[terrain];
      if (!recipe) return null;
      return memo(`step:${terrain}:${foot % 2}`, (sr) => renderStep(recipe, sr, (foot % 2) + 1));
    },
    whisper() {
      return memo('whisper', (sr) => renderWhisper(sr));
    },
    clear() {
      cache.clear();
    },
  };
}
