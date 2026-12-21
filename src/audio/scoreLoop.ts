/**
 * @module audio/scoreLoop
 * The reactive score's scheduler (docs/02 §10.3, docs/08 M8): it asks the
 * pure grammar (`score/compose.ts`) for one phrase at a time in the current
 * arrangement and schedules its notes on the AudioContext clock with a short
 * look-ahead (a timer wakes every 200 ms and books what falls in the next
 * second), so a change of arrangement is heard within a bar:
 *
 * - a *soft* change (tension or slot while exploring) lets the current bar
 *   ring out and starts the next phrase on the following barline;
 * - a *hard* change (into or out of battle, or silence) drops what is not yet
 *   booked and starts at once.
 *
 * Music-bus notes take the current Qi Deviation detune (cents), sampled as
 * each note is booked.
 */
import type { AudioEngine } from './engine.ts';
import { composePhrase, scoreRng, type ScoreEvent, type ScorePhrase } from './score/compose.ts';
import { BAR_BEATS } from './score/motifs.ts';
import type { Arrangement } from './score/tension.ts';
import type { VoiceBank } from './voices.ts';

const LOOKAHEAD = 1;
const WAKE_MS = 200;
/** A hard start leaves a breath before the first note. */
const LEAD_IN = 0.15;

export interface ScoreLoop {
  /** The arrangement to play (null: fall silent), and the battle intensity 0–1 for the drums. */
  set(arr: Arrangement | null, intensity?: number): void;
  /** The phrasing PRNG (re-seeded per run seed and slot). */
  reseed(rand: () => number): void;
  /** Current detune in cents, read as notes are booked. */
  detune(read: () => number): void;
  /** Phrases begun since the arrangement last changed (for diagnostics). */
  phrases(): number;
  stop(): void;
}

/** Whether two arrangements differ enough to cut in rather than wait for the barline. */
function hardChange(a: Arrangement | null, b: Arrangement | null): boolean {
  if (!a || !b) return true;
  return (a.scene === 'battle') !== (b.scene === 'battle') || a.music !== b.music;
}

const sameArrangement = (a: Arrangement | null, b: Arrangement | null): boolean =>
  a === b || (a !== null && b !== null && a.tension === b.tension && a.mode === b.mode && a.music === b.music && a.scene === b.scene);

export function createScoreLoop(engine: AudioEngine, bank: VoiceBank): ScoreLoop {
  // Before a run exists (the title) the phrasing has a fixed seed of its own.
  let rand: () => number = scoreRng('title', 0);
  let readDetune: () => number = () => 0;
  let arr: Arrangement | null = null;
  let intensity = 0.5;
  let index = 0;
  let begun = 0;
  let phrase: ScorePhrase | null = null;
  /** Context time the current phrase started, its end, and how many of its events are booked. */
  let start = 0;
  let end = 0;
  let booked = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const running = () => engine.status().state === 'running';

  const book = (e: ScoreEvent, at: number) => {
    const opts = { at, gain: e.gain, pan: e.pan ?? 0, bus: 'music' as const, detune: readDetune() };
    const samples = bank.score(e);
    switch (e.voice) {
      case 'drone':
        engine.play(samples, { ...opts, reverb: 0.5, duration: e.length, loop: true, fade: Math.min(2, e.length / 3) });
        break;
      case 'dizi':
        engine.play(samples, { ...opts, reverb: 0.5 });
        break;
      case 'drum':
        engine.play(samples, { ...opts, reverb: 0.2, detune: 0, gain: e.gain * (e.accent ? 1.15 : 0.85) });
        break;
      case 'bell':
        engine.play(samples, { ...opts, reverb: 0.6 });
        break;
      default:
        engine.play(samples, { ...opts, reverb: arr?.reverb ?? 0.45 });
    }
  };

  const next = (at: number) => {
    if (!arr) return;
    phrase = composePhrase(arr, index++, rand, intensity);
    begun++;
    start = at;
    end = at + phrase.seconds;
    booked = 0;
  };

  const wake = () => {
    timer = setTimeout(wake, WAKE_MS);
    if (!arr || !running()) return;
    const now = engine.now();
    const horizon = now + LOOKAHEAD;
    // Fell behind (a hidden tab, a suspended context): restart from now.
    if (phrase && end < now) phrase = null;
    if (!phrase) next(now + LEAD_IN);
    while (phrase && start < horizon) {
      const events = phrase.events;
      while (booked < events.length) {
        const e = events[booked];
        if (!e || start + e.at > horizon) break;
        if (start + e.at >= now - 0.02) book(e, start + e.at);
        booked++;
      }
      if (booked < events.length || end > horizon) break;
      next(end);
    }
  };

  const ensure = () => {
    if (timer === null) timer = setTimeout(wake, 0);
  };

  return {
    set(next, level = 0.5) {
      intensity = Math.min(1, Math.max(0, level));
      if (sameArrangement(arr, next)) return;
      const hard = hardChange(arr, next);
      arr = next;
      index = 0;
      if (!arr) {
        phrase = null;
        return;
      }
      if (hard || !phrase) {
        phrase = null;
      } else {
        // Let the current bar ring out; the new arrangement starts on the next barline.
        const bar = (BAR_BEATS * 60) / phrase.arrangement.bpm;
        const now = engine.now();
        const barline = start + Math.ceil(Math.max(0, now - start) / bar + 1e-6) * bar;
        const kept = phrase.events.filter((e) => start + e.at < barline);
        phrase = { ...phrase, events: kept, seconds: barline - start };
        end = barline;
        booked = Math.min(booked, kept.length);
      }
      ensure();
    },
    reseed(r) {
      rand = r;
    },
    detune(read) {
      readDetune = read;
    },
    phrases() {
      return begun;
    },
    stop() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      arr = null;
      phrase = null;
    },
  };
}
