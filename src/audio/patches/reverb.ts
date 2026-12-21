/**
 * @module audio/patches/reverb
 * The engine's procedural hall (docs/02 §10): a stereo impulse response of
 * decorrelated noise under an exponential decay, darkening as it fades, with
 * a soft pre-delay. Pure DSP; `audio/engine.ts` loads it into a ConvolverNode.
 */
import { noise } from './guzheng.ts';

export const REVERB_SECONDS = 2.6;

/** A stereo hall tail: decorrelated noise under an exponential decay with a soft pre-delay. */
export function reverbImpulse(sampleRate: number, seconds: number = REVERB_SECONDS): [Float32Array, Float32Array] {
  const n = Math.round(sampleRate * seconds);
  const pre = Math.round(sampleRate * 0.018);
  const channels: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)];
  channels.forEach((data, c) => {
    const rand = noise(0x5eed + c);
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sampleRate;
      // Darker as it decays: the low-pass closes over the tail.
      const a = 0.6 - 0.45 * Math.min(1, t / seconds);
      lp += a * (rand() - lp);
      data[i] = lp * Math.exp(-t * 2.4);
    }
  });
  return channels;
}
