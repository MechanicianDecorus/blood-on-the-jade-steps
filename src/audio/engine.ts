/**
 * @module audio/engine
 * The Web Audio host (docs/02 §10): one AudioContext, created and resumed on
 * the first user gesture (browsers refuse sound before one), a master bus
 * (voices → dry + convolution-reverb send → master gain → compressor → out),
 * a procedural reverb impulse response, mute, and buffer playback for the
 * rendered patches. Where Web Audio does not exist (Node, a locked-down
 * browser) every call is a quiet no-op and `status().state` is 'unavailable'.
 */
import { noise } from './patches/guzheng.ts';

export type AudioState = 'unavailable' | 'locked' | 'running' | 'suspended' | 'closed';

export interface AudioStatus {
  readonly state: AudioState;
  readonly muted: boolean;
  /** Voices started since the context was created. */
  readonly voices: number;
  readonly sampleRate: number;
}

export interface PlayOptions {
  /** Seconds from now. */
  readonly delay?: number;
  readonly gain?: number;
  /** −1 (left) … 1 (right). */
  readonly pan?: number;
  /** Send level into the reverb, 0–1. */
  readonly reverb?: number;
}

export interface AudioEngine {
  status(): AudioStatus;
  /** Creates/resumes the context. Call from a user gesture; resolves to whether sound can play. */
  unlock(): Promise<boolean>;
  setMuted(muted: boolean): void;
  /** Plays mono samples rendered at `sampleRate()`. Silently ignored while locked. */
  play(samples: Float32Array, opts?: PlayOptions): void;
  /** The rate patches should render at (the context's, or 44.1 kHz before one exists). */
  sampleRate(): number;
  dispose(): void;
}

const REVERB_SECONDS = 2.6;
const MASTER_GAIN = 0.55;

type ContextCtor = new () => AudioContext;

function contextCtor(): ContextCtor | null {
  const g = globalThis as { AudioContext?: ContextCtor; webkitAudioContext?: ContextCtor };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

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

export function createAudioEngine(ctor: ContextCtor | null = contextCtor()): AudioEngine {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let dry: GainNode | null = null;
  let wet: ConvolverNode | null = null;
  let muted = false;
  let voices = 0;
  let disposed = false;

  const build = (): AudioContext | null => {
    if (ctx || !ctor || disposed) return ctx;
    try {
      const c = new ctor();
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 3;
      comp.attack.value = 0.01;
      comp.release.value = 0.25;
      master = c.createGain();
      master.gain.value = muted ? 0 : MASTER_GAIN;
      dry = c.createGain();
      wet = c.createConvolver();
      const [l, r] = reverbImpulse(c.sampleRate);
      const ir = c.createBuffer(2, l.length, c.sampleRate);
      ir.getChannelData(0).set(l);
      ir.getChannelData(1).set(r);
      wet.buffer = ir;
      dry.connect(master);
      wet.connect(master);
      master.connect(comp);
      comp.connect(c.destination);
      ctx = c;
    } catch {
      ctx = null;
    }
    return ctx;
  };

  return {
    status() {
      const state: AudioState = !ctor ? 'unavailable' : !ctx ? 'locked' : (ctx.state as AudioState);
      return { state, muted, voices, sampleRate: ctx?.sampleRate ?? 44100 };
    },
    async unlock() {
      const c = build();
      if (!c) return false;
      try {
        if (c.state === 'suspended') await c.resume();
      } catch {
        return false;
      }
      return c.state === 'running';
    },
    setMuted(m) {
      muted = m;
      if (ctx && master) master.gain.setTargetAtTime(m ? 0 : MASTER_GAIN, ctx.currentTime, 0.05);
    },
    play(samples, opts = {}) {
      const c = ctx;
      if (!c || c.state !== 'running' || !dry || !wet || samples.length === 0) return;
      const buffer = c.createBuffer(1, samples.length, c.sampleRate);
      buffer.getChannelData(0).set(samples);
      const src = c.createBufferSource();
      src.buffer = buffer;
      const gain = c.createGain();
      gain.gain.value = opts.gain ?? 0.5;
      const pan = c.createStereoPanner();
      pan.pan.value = Math.max(-1, Math.min(1, opts.pan ?? 0));
      const send = c.createGain();
      send.gain.value = opts.reverb ?? 0.35;
      src.connect(gain).connect(pan);
      pan.connect(dry);
      pan.connect(send).connect(wet);
      src.start(c.currentTime + Math.max(0, opts.delay ?? 0));
      voices++;
    },
    sampleRate() {
      return ctx?.sampleRate ?? 44100;
    },
    dispose() {
      disposed = true;
      void ctx?.close().catch(() => undefined);
      ctx = null;
    },
  };
}

/** Unlocks the engine on the first pointer or key press anywhere in the page. */
export function unlockOnFirstGesture(engine: AudioEngine, target: EventTarget = globalThis): () => void {
  const events = ['pointerdown', 'keydown', 'touchstart'] as const;
  const handler = () => {
    detach();
    void engine.unlock();
  };
  const detach = () => events.forEach((e) => target.removeEventListener(e, handler, true));
  events.forEach((e) => target.addEventListener(e, handler, true));
  return detach;
}
