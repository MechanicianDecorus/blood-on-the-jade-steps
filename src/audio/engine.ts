/**
 * @module audio/engine
 * The Web Audio host (docs/02 §10): one AudioContext, created and resumed on
 * the first user gesture (browsers refuse sound before one), a procedural
 * reverb impulse response and buffer playback for the rendered patches.
 *
 * The graph (docs/08 M8):
 *
 *   voice → gain → pan ─┬→ bus dry ──────────────┐
 *                       └→ send → bus wet → reverb ┴→ master (volume)
 *   master → toxicity low-pass → post (mute) → compressor → out
 *   tinnitus sine → tinnitus gain ───────────↗ (post: the low-pass spares it)
 *
 * Buses: `music` (the score, drone, bells), `sfx` (battle, craft, foley, UI,
 * the slot gong) and `ambience` (the affliction layers, following the SFX
 * volume). Volumes come from the settings (ui/settings); mute closes `post`,
 * so the graph still builds and runs muted (browser checks run muted). Where
 * Web Audio does not exist (Node, a locked-down browser) every call is a quiet
 * no-op and `status().state` is 'unavailable'. `nodes()`/`graph()` count the
 * live nodes for `window.__BOJS__.audio`.
 */
import { reverbImpulse } from './patches/reverb.ts';
import { dbToGain } from './score/afflictions.ts';

export { reverbImpulse };

export type AudioState = 'unavailable' | 'locked' | 'running' | 'suspended' | 'closed';
export type Bus = 'music' | 'sfx' | 'ambience';
export const BUSES: readonly Bus[] = ['music', 'sfx', 'ambience'];

export interface AudioStatus {
  readonly state: AudioState;
  readonly muted: boolean;
  /** Voices started since the context was created. */
  readonly voices: number;
  readonly sampleRate: number;
}

export interface Volumes {
  readonly master: number;
  readonly music: number;
  readonly sfx: number;
}

/** The engine's live graph, for diagnostics (`__BOJS__.audio.graph()`). */
export interface AudioGraph {
  readonly built: boolean;
  /** All live nodes: the fixed graph plus sounding voices and loops. */
  readonly nodes: number;
  readonly fixed: number;
  readonly voices: number;
  readonly loops: number;
  readonly volumes: Volumes;
  readonly muted: boolean;
  /** The master low-pass while Toxicity ≥ 60, else null. */
  readonly lowpassHz: number | null;
  readonly tinnitus: boolean;
}

export interface PlayOptions {
  /** Seconds from now (ignored when `at` is given). */
  readonly delay?: number;
  /** Absolute context time (`now()`-based). */
  readonly at?: number;
  readonly gain?: number;
  /** −1 (left) … 1 (right). */
  readonly pan?: number;
  /** Send level into the reverb, 0–1. */
  readonly reverb?: number;
  readonly bus?: Bus;
  /** Pitch offset in cents (the Qi Deviation detune). */
  readonly detune?: number;
  /** Hold for this long (s), looping the buffer if `loop`, then fade out. */
  readonly duration?: number;
  readonly loop?: boolean;
  /** Fade in and out (s) for held voices. */
  readonly fade?: number;
}

export interface LoopOptions {
  readonly gain?: number;
  readonly bus?: Bus;
  readonly reverb?: number;
  readonly pan?: number;
  /** A slow pan sweep: rate (Hz) and depth (0–1). */
  readonly panLfo?: { readonly rate: number; readonly depth: number };
  /** Fade-in (s). */
  readonly fade?: number;
}

export interface LoopHandle {
  setGain(gain: number, seconds?: number): void;
  stop(fade?: number): void;
}

export interface ToxicityTone {
  readonly lowpassHz: number;
  readonly tinnitusHz: number;
  readonly tinnitusDb: number;
}

export interface AudioEngine {
  status(): AudioStatus;
  /** Creates/resumes the context. Call from a user gesture; resolves to whether sound can play. */
  unlock(): Promise<boolean>;
  setMuted(muted: boolean): void;
  setVolumes(volumes: Partial<Volumes>): void;
  /** The Toxicity ≥ 60 layer (docs/02 §10.4): master low-pass and tinnitus, or null to clear. */
  setToxicity(tone: ToxicityTone | null): void;
  /** Plays mono samples rendered at `sampleRate()`. Silently ignored while locked. */
  play(samples: Float32Array, opts?: PlayOptions): void;
  /** Loops mono samples until stopped (drone layers, the whisper). A no-op handle while locked. */
  loop(samples: Float32Array, opts?: LoopOptions): LoopHandle;
  /** The context clock in seconds (0 before one exists). */
  now(): number;
  /** The rate patches should render at (the context's, or 44.1 kHz before one exists). */
  sampleRate(): number;
  nodes(): number;
  graph(): AudioGraph;
  dispose(): void;
}

const MASTER_GAIN = 0.55;
const OPEN_HZ = 20000;
const NOOP_LOOP: LoopHandle = { setGain: () => undefined, stop: () => undefined };

type ContextCtor = new () => AudioContext;

function contextCtor(): ContextCtor | null {
  const g = globalThis as { AudioContext?: ContextCtor; webkitAudioContext?: ContextCtor };
  return g.AudioContext ?? g.webkitAudioContext ?? null;
}

/** The low-pass wide open: 20 kHz, kept under Nyquist (Web Audio warns past it). */
const openHz = (ctx: BaseAudioContext): number => Math.min(OPEN_HZ, ctx.sampleRate * 0.45);
const finite = (x: number | undefined, fallback: number): number => (x !== undefined && Number.isFinite(x) ? x : fallback);
const unit = (x: number | undefined, fallback: number): number => Math.min(1, Math.max(0, finite(x, fallback)));

interface BusNodes {
  readonly dry: GainNode;
  readonly wet: GainNode;
}

interface Graph {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly toxic: BiquadFilterNode;
  readonly post: GainNode;
  readonly tinnitus: OscillatorNode;
  readonly tinnitusGain: GainNode;
  readonly reverb: ConvolverNode;
  readonly buses: Readonly<Record<Bus, BusNodes>>;
  readonly fixed: number;
}

export function createAudioEngine(ctor: ContextCtor | null = contextCtor()): AudioEngine {
  let g: Graph | null = null;
  let muted = false;
  let voices = 0;
  let live = 0;
  let loops = 0;
  let disposed = false;
  let volumes: Volumes = { master: 1, music: 1, sfx: 1 };
  let toxicity: ToxicityTone | null = null;

  const busLevel = (bus: Bus) => (bus === 'music' ? volumes.music : volumes.sfx);

  /** Pushes volumes, mute and toxicity onto the graph (smoothly once running). */
  const apply = () => {
    if (!g) return;
    const t = g.ctx.currentTime;
    const set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.05);
    set(g.master.gain, MASTER_GAIN * volumes.master);
    set(g.post.gain, muted ? 0 : 1);
    for (const bus of BUSES) {
      set(g.buses[bus].dry.gain, busLevel(bus));
      set(g.buses[bus].wet.gain, busLevel(bus));
    }
    set(g.toxic.frequency, toxicity ? toxicity.lowpassHz : openHz(g.ctx));
    if (toxicity) g.tinnitus.frequency.setValueAtTime(toxicity.tinnitusHz, t);
    set(g.tinnitusGain.gain, toxicity ? dbToGain(toxicity.tinnitusDb) * volumes.master : 0);
  };

  const build = (): Graph | null => {
    if (g || !ctor || disposed) return g;
    try {
      const ctx = new ctor();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 3;
      comp.attack.value = 0.01;
      comp.release.value = 0.25;
      const post = ctx.createGain();
      post.gain.value = muted ? 0 : 1;
      const toxic = ctx.createBiquadFilter();
      toxic.type = 'lowpass';
      toxic.Q.value = 0.7;
      toxic.frequency.value = openHz(ctx);
      const master = ctx.createGain();
      master.gain.value = MASTER_GAIN * volumes.master;
      const reverb = ctx.createConvolver();
      const [l, r] = reverbImpulse(ctx.sampleRate);
      const ir = ctx.createBuffer(2, l.length, ctx.sampleRate);
      ir.getChannelData(0).set(l);
      ir.getChannelData(1).set(r);
      reverb.buffer = ir;
      const buses = {} as Record<Bus, BusNodes>;
      for (const bus of BUSES) {
        const dry = ctx.createGain();
        const wet = ctx.createGain();
        dry.connect(master);
        wet.connect(reverb);
        buses[bus] = { dry, wet };
      }
      const tinnitus = ctx.createOscillator();
      tinnitus.type = 'sine';
      const tinnitusGain = ctx.createGain();
      tinnitusGain.gain.value = 0;
      tinnitus.connect(tinnitusGain).connect(post);
      tinnitus.start();
      reverb.connect(master);
      master.connect(toxic).connect(post).connect(comp).connect(ctx.destination);
      // comp, post, toxic, master, reverb, tinnitus + its gain, two per bus.
      g = { ctx, master, toxic, post, tinnitus, tinnitusGain, reverb, buses, fixed: 7 + 2 * BUSES.length };
      apply();
    } catch {
      g = null;
    }
    return g;
  };

  const running = (): Graph | null => (g && g.ctx.state === 'running' ? g : null);

  /** gain → pan → bus dry, and pan → send → bus wet. Returns the voice's input and its node count. */
  const strip = (graph: Graph, gain: number, pan: number, reverb: number, bus: Bus) => {
    const amp = graph.ctx.createGain();
    amp.gain.value = Math.max(0, gain);
    const panner = graph.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    const send = graph.ctx.createGain();
    send.gain.value = unit(reverb, 0.35);
    amp.connect(panner);
    panner.connect(graph.buses[bus].dry);
    panner.connect(send).connect(graph.buses[bus].wet);
    return { amp, panner, send };
  };

  const buffer = (graph: Graph, samples: Float32Array): AudioBuffer => {
    const b = graph.ctx.createBuffer(1, samples.length, graph.ctx.sampleRate);
    b.getChannelData(0).set(samples);
    return b;
  };

  return {
    status() {
      const state: AudioState = !ctor ? 'unavailable' : !g ? 'locked' : (g.ctx.state as AudioState);
      return { state, muted, voices, sampleRate: g?.ctx.sampleRate ?? 44100 };
    },
    async unlock() {
      const graph = build();
      if (!graph) return false;
      try {
        if (graph.ctx.state === 'suspended') await graph.ctx.resume();
      } catch {
        return false;
      }
      return graph.ctx.state === 'running';
    },
    setMuted(m) {
      muted = m;
      apply();
    },
    setVolumes(v) {
      volumes = { master: unit(v.master, volumes.master), music: unit(v.music, volumes.music), sfx: unit(v.sfx, volumes.sfx) };
      apply();
    },
    setToxicity(tone) {
      toxicity = tone;
      apply();
    },
    play(samples, opts = {}) {
      const graph = running();
      if (!graph || samples.length === 0) return;
      const ctx = graph.ctx;
      const src = ctx.createBufferSource();
      src.buffer = buffer(graph, samples);
      src.playbackRate.value = 2 ** (finite(opts.detune, 0) / 1200);
      const { amp } = strip(graph, finite(opts.gain, 0.5), finite(opts.pan, 0), finite(opts.reverb, 0.35), opts.bus ?? 'sfx');
      src.connect(amp);
      const start = Math.max(ctx.currentTime, opts.at !== undefined ? finite(opts.at, 0) : ctx.currentTime + Math.max(0, finite(opts.delay, 0)));
      if (opts.duration !== undefined) {
        // A held voice: fade in, hold (looping if asked), fade out, stop.
        const hold = Math.max(0.05, finite(opts.duration, 1));
        const fade = Math.min(hold / 2, Math.max(0.005, finite(opts.fade, 0.05)));
        const level = amp.gain.value;
        src.loop = opts.loop ?? false;
        amp.gain.setValueAtTime(0, start);
        amp.gain.linearRampToValueAtTime(level, start + fade);
        amp.gain.setValueAtTime(level, start + hold - fade);
        amp.gain.linearRampToValueAtTime(0, start + hold);
        src.start(start);
        src.stop(start + hold + 0.02);
      } else {
        src.start(start);
      }
      voices++;
      live += 4;
      src.onended = () => {
        live -= 4;
        src.disconnect();
      };
    },
    loop(samples, opts = {}) {
      const graph = running();
      if (!graph || samples.length === 0) return NOOP_LOOP;
      const ctx = graph.ctx;
      const src = ctx.createBufferSource();
      src.buffer = buffer(graph, samples);
      src.loop = true;
      const level = Math.max(0, finite(opts.gain, 0.3));
      const { amp, panner } = strip(graph, 0, finite(opts.pan, 0), finite(opts.reverb, 0.35), opts.bus ?? 'ambience');
      amp.gain.setTargetAtTime(level, ctx.currentTime, Math.max(0.01, finite(opts.fade, 1)) / 3);
      src.connect(amp);
      let count = 4;
      let lfo: OscillatorNode | null = null;
      if (opts.panLfo) {
        lfo = ctx.createOscillator();
        lfo.frequency.value = Math.max(0.001, finite(opts.panLfo.rate, 0.05));
        const depth = ctx.createGain();
        depth.gain.value = unit(opts.panLfo.depth, 0.6);
        lfo.connect(depth).connect(panner.pan);
        lfo.start();
        count += 2;
      }
      src.start();
      voices++;
      loops++;
      live += count;
      let stopped = false;
      return {
        setGain(gain, seconds = 0.5) {
          if (stopped) return;
          amp.gain.setTargetAtTime(Math.max(0, finite(gain, 0)), ctx.currentTime, Math.max(0.01, seconds) / 3);
        },
        stop(fade = 0.6) {
          if (stopped) return;
          stopped = true;
          const at = ctx.currentTime + Math.max(0.02, fade);
          amp.gain.setTargetAtTime(0, ctx.currentTime, Math.max(0.01, fade) / 4);
          src.stop(at);
          lfo?.stop(at);
          src.onended = () => {
            live -= count;
            loops--;
            src.disconnect();
          };
        },
      };
    },
    now() {
      return g?.ctx.currentTime ?? 0;
    },
    sampleRate() {
      return g?.ctx.sampleRate ?? 44100;
    },
    nodes() {
      return g ? g.fixed + live : 0;
    },
    graph() {
      return {
        built: g !== null,
        nodes: g ? g.fixed + live : 0,
        fixed: g?.fixed ?? 0,
        voices: live,
        loops,
        volumes,
        muted,
        lowpassHz: toxicity?.lowpassHz ?? null,
        tinnitus: toxicity !== null,
      };
    },
    dispose() {
      disposed = true;
      void g?.ctx.close().catch(() => undefined);
      g = null;
    },
  };
}

/** Unlocks the engine on the first pointer or key press anywhere in the page, then calls `then`. */
export function unlockOnFirstGesture(engine: AudioEngine, target: EventTarget = globalThis, then?: (ok: boolean) => void): () => void {
  const events = ['pointerdown', 'keydown', 'touchstart'] as const;
  const handler = () => {
    detach();
    void engine.unlock().then((ok) => then?.(ok));
  };
  const detach = () => events.forEach((e) => target.removeEventListener(e, handler, true));
  events.forEach((e) => target.addEventListener(e, handler, true));
  return detach;
}
