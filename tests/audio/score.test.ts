/**
 * M8 gate (docs/08 M8, docs/02 §10.3–10.4): the score grammar. Every slot mode
 * has eight two-bar motif cells chained by weighted Markov transitions; a
 * phrase opens on an opener, follows only authored transitions and resolves on
 * the mode's tonic or fifth; the guzheng carries the melody and the dizi
 * answers every other phrase. The tension director reads only the perceived
 * run (days left, the public rank against the third seat, setbacks, battle and
 * the arena's music) and picks the arrangement: 60 / 72 / 84 / 108 bpm, yu
 * phrasing from tension 2, drums on beats 1 and 3, a tremolo ostinato in
 * battle. The affliction layers follow Qi Deviation, Heart Demon and
 * Toxicity. Phrasing comes from a presentation PRNG seeded by the run seed and
 * the slot, and never touches `run.rng`.
 */
import { describe, expect, it } from 'vitest';
import { AFFLICTION, afflictionLayers, detuneStep, heartbeatBpm, NO_LAYERS } from '../../src/audio/score/afflictions';
import { composePhrase, scoreRng, type ScoreEvent } from '../../src/audio/score/compose';
import { MOTIF_CELLS, OSTINATO_CELLS } from '../../src/audio/score/motifCells';
import { CELL_BEATS, cadenceNotes, chainCells, isCadenceCell, motifScale, parseCell, type MotifCell } from '../../src/audio/score/motifs';
import { modeSteps, SLOT_MODES } from '../../src/audio/score/pentatonic';
import { ARENA_MUSIC, arrange, tensionInput, tensionOf, type ArenaMusic, type TensionInput, type TensionState } from '../../src/audio/score/tension';
import { INNER_SECT_SEATS } from '../../src/core/constants';
import { perceiveRun } from '../../src/core/scrutiny/perceive';
import { TIME_SLOTS } from '../../src/core/schema';
import { content, deepFreeze, draftOf, newRun } from '../helpers/run';

const MODES = Object.values(SLOT_MODES);
const CALM: TensionInput = { scene: 'explore', daysLeft: 20, rank: 2, seats: INNER_SECT_SEATS, setbacks: 0, severe: false, music: null };

const melody = (events: readonly ScoreEvent[]) => events.filter((e) => e.voice === 'guzheng' || e.voice === 'tremolo');
const of = (events: readonly ScoreEvent[], voice: ScoreEvent['voice']) => events.filter((e) => e.voice === voice);

describe('motif cells', () => {
  it('the four slot modes are zhi, gong, shang and yu, each with a perfect fifth on degree 3', () => {
    expect(SLOT_MODES).toEqual({ dawn: 'zhi', morning: 'gong', afternoon: 'shang', night: 'yu' });
    for (const mode of MODES) expect(modeSteps(mode)[3]).toBe(7);
  });

  it('every mode has eight two-bar cells that parse, stay in range and resolve where they say', () => {
    for (const mode of MODES) {
      const cells = MOTIF_CELLS[mode];
      expect(cells, mode).toHaveLength(8);
      expect(new Set(cells.map((c) => c.id)).size).toBe(8);
      const scale = motifScale(mode);
      for (const cell of cells) {
        const beats = cell.steps.reduce((s, x) => s + x.beats, 0);
        expect(beats, cell.id).toBe(CELL_BEATS);
        for (const s of cell.steps) if (s.degree !== null) expect(scale[s.degree], `${cell.id} degree ${s.degree}`).toBeDefined();
        if (cell.role === 'cadence') expect(isCadenceCell(cell), cell.id).toBe(true);
      }
      expect(cells.filter((c) => c.role === 'open').length, mode).toBeGreaterThanOrEqual(2);
      expect(cells.filter((c) => c.role === 'cadence').length, mode).toBeGreaterThanOrEqual(2);
    }
  });

  it('transitions are weighted, stay inside the mode, and every cell can step straight to a cadence', () => {
    for (const cells of [...MODES.map((m) => MOTIF_CELLS[m]), OSTINATO_CELLS]) {
      const ids = new Set(cells.map((c) => c.id));
      for (const cell of cells) {
        expect(cell.next.length, cell.id).toBeGreaterThan(0);
        for (const [to, w] of cell.next) {
          expect(ids.has(to), `${cell.id} → ${to}`).toBe(true);
          expect(w).toBeGreaterThan(0);
        }
        const cadence = cell.next.some(([to]) => cells.find((c) => c.id === to)?.role === 'cadence');
        expect(cadence, `${cell.id} reaches a cadence`).toBe(true);
      }
      // Every cell is reachable from an opener.
      const seen = new Set(cells.filter((c) => c.role === 'open').map((c) => c.id));
      for (let pass = 0; pass < cells.length; pass++) for (const c of cells) if (seen.has(c.id)) for (const [to] of c.next) seen.add(to);
      expect([...seen].sort()).toEqual([...ids].sort());
    }
  });

  it('the cell notation: degree:beats, a press (b), a tremolo (t), a rest (-)', () => {
    expect(parseCell('5:1 6b:0.5 3t:2 -:4.5')).toEqual([
      { degree: 5, beats: 1, art: 'pluck' },
      { degree: 6, beats: 0.5, art: 'press' },
      { degree: 3, beats: 2, art: 'tremolo' },
      { degree: null, beats: 4.5, art: 'pluck' },
    ]);
    expect(() => parseCell('5:x')).toThrow();
    expect(() => parseCell('q:1')).toThrow();
  });

  it('chains open on an opener, follow only authored transitions and end on a cadence', () => {
    for (const mode of MODES) {
      const cells = MOTIF_CELLS[mode];
      const rand = scoreRng('jade-0001', 7);
      for (let n = 0; n < 200; n++) {
        const length = 2 + (n % 3);
        const chain = chainCells(cells, length, rand);
        expect(chain).toHaveLength(length);
        expect(chain[0]?.role).toBe('open');
        expect(chain.at(-1)?.role).toBe('cadence');
        for (let i = 1; i < chain.length; i++) {
          const from = chain[i - 1] as MotifCell;
          expect(from.next.map(([to]) => to), `${from.id} → ${chain[i]?.id}`).toContain(chain[i]?.id);
        }
      }
    }
  });

  it('the Markov weights shape the walk: each transition is taken in proportion to its weight', () => {
    for (const mode of MODES) {
      const opener = MOTIF_CELLS[mode].find((c) => c.role === 'open') as MotifCell;
      const total = opener.next.reduce((s, [, w]) => s + w, 0);
      const counts = new Map<string, number>();
      const rand = scoreRng('markov', 0);
      const N = 6000;
      for (let n = 0; n < N; n++) {
        const second = chainCells(MOTIF_CELLS[mode], 3, rand, opener)[1]?.id ?? '';
        counts.set(second, (counts.get(second) ?? 0) + 1);
      }
      for (const [to, w] of opener.next) expect((counts.get(to) ?? 0) / N, `${opener.id} → ${to}`).toBeCloseTo(w / total, 1);
    }
  });
});

describe('phrases', () => {
  it('resolve onto the tonic or the fifth, stay in the mode and fill whole bars', () => {
    for (const slot of TIME_SLOTS) {
      for (const tension of [0, 1, 2] as const) {
        const arr = arrange(tension, slot, null, 'explore');
        const scale = new Set(motifScale(arr.mode));
        const rand = scoreRng('jade-0001', 3);
        for (let i = 0; i < 40; i++) {
          const p = composePhrase(arr, i, rand);
          const tune = melody(p.events);
          expect(tune.length, `${slot} t${tension}`).toBeGreaterThan(0);
          for (const e of [...tune, ...of(p.events, 'dizi')]) expect(scale.has(e.midi), `${e.voice} ${e.midi}`).toBe(true);
          const last = tune.reduce((a, b) => (b.at >= a.at ? b : a));
          expect(cadenceNotes(arr.mode)).toContain(last.midi);
          const beat = 60 / arr.bpm;
          expect(p.seconds / beat % 4, 'whole bars').toBeCloseTo(0, 6);
          for (const e of p.events) expect(e.at + 1e-9).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('the dizi answers every other phrase from tension 1; tension 0 is a guzheng solo', () => {
    const rand = scoreRng('dizi', 1);
    for (let i = 0; i < 12; i++) expect(of(composePhrase(arrange(0, 'night', null, 'explore'), i, rand).events, 'dizi')).toEqual([]);
    for (const tension of [1, 2] as const) {
      const arr = arrange(tension, 'morning', null, 'explore');
      for (let i = 0; i < 12; i++) {
        const dizi = of(composePhrase(arr, i, rand).events, 'dizi');
        if (i % 2 === 0) expect(dizi, `phrase ${i}`).toEqual([]);
        else {
          expect(dizi.length, `phrase ${i}`).toBeGreaterThan(0);
          const lastDizi = dizi.reduce((a, b) => (b.at >= a.at ? b : a));
          expect(cadenceNotes(arr.mode)).toContain(lastDizi.midi);
        }
      }
    }
  });

  it('tension 0 is sparse: fewer notes and longer rests than tension 1', () => {
    const count = (t: TensionState) => {
      const rand = scoreRng('sparse', 2);
      let notes = 0;
      let seconds = 0;
      for (let i = 0; i < 40; i++) {
        const p = composePhrase(arrange(t, 'afternoon', null, 'explore'), i, rand);
        notes += melody(p.events).length;
        seconds += p.seconds;
      }
      return notes / seconds;
    };
    expect(count(0)).toBeLessThan(count(1) * 0.75);
  });

  it('presentation phrasing replays per seed and slot and differs between slots', () => {
    const arr = arrange(1, 'dawn', null, 'explore');
    const a = composePhrase(arr, 0, scoreRng('jade-0001', 4));
    expect(composePhrase(arr, 0, scoreRng('jade-0001', 4))).toEqual(a);
    expect(composePhrase(arr, 0, scoreRng('jade-0001', 5))).not.toEqual(a);
    expect(composePhrase(arr, 0, scoreRng('jade-0002', 4))).not.toEqual(a);
  });
});

describe('tension director', () => {
  it('reads tension from what the disciple can see', () => {
    expect(tensionOf(CALM)).toBe(0);
    expect(tensionOf({ ...CALM, daysLeft: 4 })).toBe(1);
    expect(tensionOf({ ...CALM, daysLeft: 5 })).toBe(0);
    expect(tensionOf({ ...CALM, rank: INNER_SECT_SEATS + 1 })).toBe(1);
    expect(tensionOf({ ...CALM, rank: INNER_SECT_SEATS })).toBe(0);
    expect(tensionOf({ ...CALM, setbacks: 1 })).toBe(1);
    expect(tensionOf({ ...CALM, setbacks: 1, severe: true })).toBe(2);
    expect(tensionOf({ ...CALM, daysLeft: 2, rank: 5 })).toBe(2);
    expect(tensionOf({ ...CALM, daysLeft: 2, rank: 5, setbacks: 3, severe: true })).toBe(2);
    expect(tensionOf({ ...CALM, scene: 'battle', music: 'spar' })).toBe(3);
    expect(tensionOf({ ...CALM, scene: 'battle', daysLeft: 1, setbacks: 4 })).toBe(3);
    expect(tensionOf({ ...CALM, scene: 'trial', music: 'inheritance' })).toBe(1);
    expect(tensionOf({ ...CALM, scene: 'wheel', daysLeft: 0, setbacks: 3 })).toBe(0);
    expect(tensionOf({ ...CALM, scene: 'title' })).toBe(0);
  });

  it('builds its input from the perceived run only: days left, public rank, afflictions and the battle', () => {
    const run = deepFreeze(newRun({ seed: 'tension-1' }));
    const view = perceiveRun(run, content);
    const input = tensionInput(view, 'explore', null);
    expect(input.daysLeft).toBe(29);
    expect(input.setbacks).toBe(0);
    expect(input.severe).toBe(false);
    const board = [view.merit.net, ...view.rivals.filter((r) => !r.expelled).map((r) => r.merit)];
    expect(input.rank).toBe(1 + board.slice(1).filter((m) => m > view.merit.net).length);

    const d = draftOf(run);
    d.character.afflictions.qiDeviation = 3;
    d.character.afflictions.toxicity = 70;
    d.calendar.slot = 27 * 4;
    const hurt = tensionInput(perceiveRun(deepFreeze(d), content), 'explore', null);
    expect(hurt).toMatchObject({ daysLeft: 2, setbacks: 2, severe: true });
    expect(tensionOf(hurt)).toBe(2);
    // A towering merit total puts the disciple first on the board.
    expect(tensionInput({ ...view, merit: { ...view.merit, net: 1e9 } }, 'explore', null).rank).toBe(1);
    expect(tensionInput(view, 'battle', 'boss')).toMatchObject({ scene: 'battle', music: 'boss' });
  });

  it('arranges each tension: tempo, instruments, yu phrasing and the drum pattern', () => {
    expect([0, 1, 2, 3].map((t) => arrange(t as TensionState, 'morning', 'danger', t === 3 ? 'battle' : 'explore').bpm)).toEqual([60, 72, 84, 108]);
    const zero = arrange(0, 'morning', null, 'explore');
    expect(zero).toMatchObject({ melody: 'sparse', dizi: false, drums: 'none', drone: false, mode: 'gong' });
    expect(zero.reverb).toBeGreaterThan(arrange(1, 'morning', null, 'explore').reverb);
    expect(arrange(1, 'dawn', null, 'explore')).toMatchObject({ dizi: true, drums: 'none', mode: 'zhi' });
    for (const slot of TIME_SLOTS) expect(arrange(2, slot, null, 'explore')).toMatchObject({ mode: 'yu', drums: 'one_three', drone: true, dizi: true });

    const two = composePhrase(arrange(2, 'dawn', null, 'explore'), 0, scoreRng('drums', 0));
    const beat = 60 / 84;
    const drumBeats = of(two.events, 'drum').map((e) => Math.round((e.at / beat) * 1000) / 1000);
    expect(drumBeats.length).toBeGreaterThan(0);
    for (const b of drumBeats) expect([0, 2]).toContain(b % 4);
    expect(of(two.events, 'drone').length).toBeGreaterThan(0);
  });

  it('battle is a tremolo ostinato over a drum pattern; the arena music adds its colour', () => {
    const music = (m: ArenaMusic) => composePhrase(arrange(3, 'afternoon', m, 'battle'), 0, scoreRng('arena', 1)).events;
    expect(ARENA_MUSIC).toEqual(['spar', 'danger', 'boss', 'inheritance']);
    for (const m of ARENA_MUSIC) {
      const ev = music(m);
      expect(of(ev, 'tremolo').length, m).toBeGreaterThan(0);
      expect(of(ev, 'drum').length, m).toBeGreaterThan(0);
      expect(of(ev, 'dizi'), m).toEqual([]);
    }
    expect(of(music('spar'), 'drone')).toEqual([]);
    expect(arrange(3, 'afternoon', 'spar', 'battle').mode).toBe('shang');
    expect(of(music('danger'), 'drone').length).toBeGreaterThan(0);
    expect(arrange(3, 'afternoon', 'danger', 'battle').mode).toBe('yu');
    // The boss rings a bell on every downbeat.
    const boss = arrange(3, 'night', 'boss', 'battle');
    const bar = (4 * 60) / boss.bpm;
    const p = composePhrase(boss, 0, scoreRng('arena', 1));
    const bells = of(p.events, 'bell').map((e) => Math.round((e.at / bar) * 1e6) / 1e6);
    expect(bells).toEqual(Array.from({ length: Math.round(p.seconds / bar) }, (_, i) => i));
    // The inheritance: slow bells and the reversed guzheng.
    const inh = music('inheritance');
    expect(of(inh, 'bell').length).toBeGreaterThan(0);
    expect(of(inh, 'bell').length).toBeLessThan(bells.length);
    expect(of(inh, 'reverse_guzheng').length).toBeGreaterThan(0);
    // The trial (no battle) keeps the inheritance colour, slowly.
    const trial = arrange(tensionOf({ ...CALM, scene: 'trial', music: 'inheritance' }), 'night', 'inheritance', 'trial');
    expect(trial).toMatchObject({ bells: 'slow', reversed: true, drums: 'none', bpm: 60 });
  });
});

describe('affliction soundscape', () => {
  it('a clear body plays no layer', () => {
    expect(afflictionLayers({ qiDeviation: 0, heartDemon: 0, toxicity: 0 })).toEqual(NO_LAYERS);
  });

  it('Qi Deviation: a 55/48 Hz heartbeat from stage 1, 60 → 90 bpm; from stage 3 the music detunes ±25 cents', () => {
    expect(AFFLICTION.heartbeatHz).toEqual([55, 48]);
    expect([1, 2, 3, 4].map(heartbeatBpm)).toEqual([60, 70, 80, 90]);
    expect(afflictionLayers({ qiDeviation: 1, heartDemon: 0, toxicity: 0 }).heartbeat?.bpm).toBe(60);
    expect(afflictionLayers({ qiDeviation: 2, heartDemon: 0, toxicity: 0 }).detune).toBeNull();
    expect(afflictionLayers({ qiDeviation: 3, heartDemon: 0, toxicity: 0 }).detune).toEqual({ cents: 25 });
    const rand = scoreRng('walk', 0);
    let c = 0;
    let moved = 0;
    for (let i = 0; i < 2000; i++) {
      const next = detuneStep(c, rand, 25);
      expect(Math.abs(next)).toBeLessThanOrEqual(25);
      expect(Math.abs(next - c)).toBeLessThanOrEqual(AFFLICTION.detuneStepCents + 1e-9);
      if (next !== c) moved++;
      c = next;
    }
    expect(moved).toBeGreaterThan(1500);
  });

  it('Heart Demon: the whisper from 1 stack (a, o, u); from 3 stacks the phantom tell is armed', () => {
    expect(afflictionLayers({ qiDeviation: 0, heartDemon: 1, toxicity: 0 }).whisper).toMatchObject({ vowels: ['a', 'o', 'u'] });
    expect(afflictionLayers({ qiDeviation: 0, heartDemon: 2, toxicity: 0 }).phantomTell).toBe(false);
    expect(afflictionLayers({ qiDeviation: 0, heartDemon: 3, toxicity: 0 }).phantomTell).toBe(true);
    const a = afflictionLayers({ qiDeviation: 0, heartDemon: 1, toxicity: 0 }).whisper?.gain ?? 0;
    const b = afflictionLayers({ qiDeviation: 0, heartDemon: 5, toxicity: 0 }).whisper?.gain ?? 0;
    expect(b).toBeGreaterThan(a);
  });

  it('Toxicity ≥ 60: the master bus closes to 6 kHz and a 7.2 kHz tinnitus rings at −42 dB', () => {
    expect(afflictionLayers({ qiDeviation: 0, heartDemon: 0, toxicity: 59 }).toxicity).toBeNull();
    expect(afflictionLayers({ qiDeviation: 0, heartDemon: 0, toxicity: 60 }).toxicity).toEqual({ lowpassHz: 6000, tinnitusHz: 7200, tinnitusDb: -42 });
  });

  it('scoring a run never touches its sim RNG', () => {
    const run = deepFreeze(newRun({ seed: 'rng-guard' }));
    const before = JSON.stringify(run.rng);
    const view = perceiveRun(run, content);
    const rand = scoreRng(view.seed, view.calendar.slot);
    for (let i = 0; i < 20; i++) composePhrase(arrange(tensionOf(tensionInput(view, 'explore', null)), view.calendar.timeSlot, null, 'explore'), i, rand);
    afflictionLayers(view.character.afflictions);
    expect(JSON.stringify(run.rng)).toBe(before);
  });
});
