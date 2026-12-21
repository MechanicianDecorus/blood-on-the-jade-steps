/**
 * @module audio/patches/gong
 * The slot-change bell (docs/02 §10.2): a soft mallet on a bronze singing bowl,
 * marking `slot_advanced`. Additive synthesis of the bowl's inharmonic
 * partials, each a slightly detuned pair so it beats ("wah-wah") as real
 * bowls do, with longer decays on the low partials. Pure DSP like the guzheng.
 *
 * The same bowl serves the score's temple bells (boss downbeats, the slow
 * inheritance bells, docs/02 §10.3), and, reversed, the Heart Demon's
 * phantom tell (docs/02 §10.4): a small bell that swells and stops dead.
 */
import { fadeIn, fadeOut, normalise, reversed } from './dsp.ts';

export interface BowlOptions {
  readonly freq: number;
  readonly sampleRate: number;
  readonly seconds: number;
  /** 0 = felt mallet (fundamental-heavy) … 1 = wooden striker (bright). */
  readonly hardness?: number;
}

/** Partial ratios (docs/02 §10.1: 1, 2.76, 5.4, 8.93), levels, decay times (s) and beat rates (Hz). */
export const BOWL_PARTIALS: readonly { readonly ratio: number; readonly level: number; readonly decay: number; readonly beat: number }[] = [
  { ratio: 1, level: 1, decay: 5.5, beat: 0.7 },
  { ratio: 2.76, level: 0.45, decay: 3.1, beat: 1.3 },
  { ratio: 5.4, level: 0.2, decay: 1.6, beat: 2.1 },
  { ratio: 8.93, level: 0.08, decay: 0.8, beat: 3.4 },
];

/** Renders one strike; peaks at 0.9. */
export function renderBowl(o: BowlOptions): Float32Array {
  const sr = o.sampleRate;
  const n = Math.max(0, Math.round(o.seconds * sr));
  const out = new Float32Array(n);
  if (n === 0 || !(o.freq > 0)) return out;
  const hard = Math.min(1, Math.max(0, o.hardness ?? 0.25));
  const attack = Math.max(1, Math.round((0.012 - 0.009 * hard) * sr));
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = 0;
    for (const [k, p] of BOWL_PARTIALS.entries()) {
      const f = o.freq * p.ratio;
      if (f >= sr / 2) continue;
      const level = p.level * (k === 0 ? 1 : 0.4 + 1.2 * hard);
      const env = Math.exp(-t / p.decay);
      const a = Math.sin(2 * Math.PI * (f - p.beat / 2) * t);
      const b = Math.sin(2 * Math.PI * (f + p.beat / 2) * t + 0.7 * k);
      s += level * env * 0.5 * (a + b);
    }
    // Raised-cosine mallet contact.
    if (i < attack) s *= 0.5 - 0.5 * Math.cos((Math.PI * i) / attack);
    out[i] = s;
    const m = Math.abs(s);
    if (m > peak) peak = m;
  }
  const gain = peak > 0 ? 0.9 / peak : 0;
  for (let i = 0; i < n; i++) out[i] = (out[i] ?? 0) * gain;
  return out;
}

/** The tell's bell: C6, a hard striker, cut to 1.1 s so the reversed swell is short. */
export const TELL_HZ = 1046.5;
export const TELL_SECONDS = 1.1;

/** The phantom tell (docs/02 §10.4): a small bell played backwards, swelling into silence. */
export function renderTell(sampleRate: number): Float32Array {
  const bell = renderBowl({ freq: TELL_HZ, sampleRate, seconds: TELL_SECONDS, hardness: 0.6 });
  return normalise(fadeOut(fadeIn(reversed(bell), sampleRate, 0.35), sampleRate, 0.006));
}
