/**
 * Audio patches and the headless engine (docs/02 §10, docs/08 M2): the
 * Karplus–Strong guzheng and the singing bowl render deterministic, bounded,
 * decaying buffers at the right pitch, and the engine is a quiet no-op where
 * Web Audio does not exist (Node, headless checks).
 */
import { describe, expect, it } from 'vitest';
import { createAudioEngine, reverbImpulse } from '../../src/audio/engine';
import { renderBowl } from '../../src/audio/patches/gong';
import { BEND_SECONDS, renderPluck } from '../../src/audio/patches/guzheng';
import { midiToHz } from '../../src/audio/score/pentatonic';

const SR = 44100;

function rms(x: Float32Array, from: number, to: number): number {
  let s = 0;
  for (let i = from; i < to; i++) s += (x[i] ?? 0) ** 2;
  return Math.sqrt(s / Math.max(1, to - from));
}

/**
 * Fundamental by autocorrelation over [from, from + len), searching 60–2000 Hz:
 * the first lag that reaches 90% of the best (later multiples of the period
 * can score marginally higher when the envelope swells, as a beating bowl does).
 */
function pitch(x: Float32Array, from: number, len: number): number {
  const ac = (lag: number) => {
    let s = 0;
    for (let i = from; i < from + len; i++) s += (x[i] ?? 0) * (x[i + lag] ?? 0);
    return s;
  };
  const lags: number[] = [];
  for (let lag = Math.floor(SR / 2000); lag <= Math.ceil(SR / 60); lag++) lags.push(lag);
  const scores = lags.map(ac);
  const max = Math.max(...scores);
  let bestLag = lags[0] ?? 1;
  for (let k = 1; k < lags.length - 1; k++) {
    const s = scores[k] ?? 0;
    if (s >= 0.9 * max && s >= (scores[k - 1] ?? 0) && s >= (scores[k + 1] ?? 0)) {
      bestLag = lags[k] ?? bestLag;
      break;
    }
  }
  // Parabolic refinement around the peak.
  const a = ac(bestLag - 1);
  const b = ac(bestLag);
  const c = ac(bestLag + 1);
  const shift = (a - c) / (2 * (a - 2 * b + c));
  return SR / (bestLag + (Number.isFinite(shift) ? shift : 0));
}

function peak(x: Float32Array): number {
  let p = 0;
  for (const v of x) p = Math.max(p, Math.abs(v));
  return p;
}

describe('guzheng (Karplus–Strong)', () => {
  const a4 = renderPluck({ freq: 440, sampleRate: SR, seconds: 1.5, seed: 7 });

  it('renders a bounded, finite buffer of the asked length', () => {
    expect(a4.length).toBe(Math.round(1.5 * SR));
    expect(a4.every(Number.isFinite)).toBe(true);
    expect(peak(a4)).toBeCloseTo(0.9, 5);
  });

  it('is deterministic per seed', () => {
    expect(renderPluck({ freq: 440, sampleRate: SR, seconds: 1.5, seed: 7 })).toEqual(a4);
    expect(renderPluck({ freq: 440, sampleRate: SR, seconds: 1.5, seed: 8 })).not.toEqual(a4);
  });

  it('decays like a plucked string', () => {
    const head = rms(a4, 0, SR * 0.1);
    const tail = rms(a4, SR * 1.3, SR * 1.5);
    expect(tail).toBeLessThan(head * 0.5);
  });

  it('sounds at the asked pitch (within 10 cents)', () => {
    for (const midi of [55, 67, 79]) {
      const f = midiToHz(midi);
      const x = renderPluck({ freq: f, sampleRate: SR, seconds: 0.5, vibratoCents: 0 });
      const cents = 1200 * Math.log2(pitch(x, Math.round(SR * 0.05), 4096) / f);
      expect(Math.abs(cents)).toBeLessThan(10);
    }
  });

  it('the press bend raises the pitch by about two semitones', () => {
    const f = midiToHz(62);
    const x = renderPluck({ freq: f, sampleRate: SR, seconds: 1, bend: 2, bendAt: 0.1, vibratoCents: 0 });
    const after = pitch(x, Math.round(SR * (0.1 + BEND_SECONDS + 0.05)), 4096);
    const semis = 12 * Math.log2(after / f);
    expect(semis).toBeGreaterThan(1.8);
    expect(semis).toBeLessThan(2.2);
  });

  it('is silent for degenerate input instead of throwing', () => {
    expect(renderPluck({ freq: 0, sampleRate: SR, seconds: 0.1 }).every((v) => v === 0)).toBe(true);
    expect(renderPluck({ freq: 440, sampleRate: SR, seconds: 0 }).length).toBe(0);
  });
});

describe('singing bowl', () => {
  it('is bounded, decays slowly, and is fundamental-heavy', () => {
    const x = renderBowl({ freq: 261.63, sampleRate: SR, seconds: 3 });
    expect(x.length).toBe(3 * SR);
    expect(peak(x)).toBeCloseTo(0.9, 5);
    expect(rms(x, SR * 2.5, SR * 3)).toBeLessThan(rms(x, 0, SR * 0.5));
    expect(rms(x, SR * 2.5, SR * 3)).toBeGreaterThan(0.01);
    // Starts softly: a felt mallet, not a click.
    expect(Math.abs(x[0] ?? 1)).toBeLessThan(0.01);
    const f = pitch(x, SR, 8192);
    expect(Math.abs(1200 * Math.log2(f / 261.63))).toBeLessThan(15);
  });
});

describe('audio engine', () => {
  it('is a quiet no-op without Web Audio', async () => {
    const engine = createAudioEngine(null);
    expect(engine.status()).toEqual({ state: 'unavailable', muted: false, voices: 0, sampleRate: 44100 });
    await expect(engine.unlock()).resolves.toBe(false);
    engine.setMuted(true);
    engine.play(new Float32Array(10));
    expect(engine.status()).toMatchObject({ state: 'unavailable', muted: true, voices: 0 });
    engine.dispose();
  });

  it('builds a decaying stereo reverb impulse', () => {
    const [l, r] = reverbImpulse(8000, 1);
    expect(l.length).toBe(8000);
    expect(l).not.toEqual(r);
    expect(rms(l, 6000, 8000)).toBeLessThan(rms(l, 200, 2000));
  });
});
