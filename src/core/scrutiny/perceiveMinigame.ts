/**
 * @module core/scrutiny/perceiveMinigame
 * A live minigame session as the disciple perceives it (docs/04 §3–§5, the
 * Perception Firewall of docs/01 §3.3). The session's own state carries hidden
 * truth (herb flaws, the true lattice, the doctored row); UI, engine, audio and
 * bots read sessions only through `perceiveSession`.
 *
 * Perception-gated tells (docs/04 §4.3, §5.2), by the perceived verdict of the
 * instance involved (an appraisal, or knowledge that names the flaw):
 *   heavy_metal herb     ash-grey smoke at the drop (`suspicious` or better)
 *   rotten_binder herb   the heat gauge sticks for GAUGE_STICK_TICKS after the
 *                        drop, for everyone; `gaugeStuck` names it only for a
 *                        disciple who suspects the herb
 *   fire_poison herb     the +80 heat spike is mechanical: anyone can read it
 *   doctored copy        `suspicious`: fresh-ink shimmer on the tampered row and
 *                        one decoy row; `flawed`: the row outlined in vermilion
 * The Inheritance Trial (M7) shows only the stroke on the water, and the next one
 * to a disciple who holds the ballad (`preview`).
 */
import { SIN_ONE } from '../math/lut.ts';
import type { BodyTemperingState, Judgement } from '../minigames/bodyTempering.ts';
import type { MeridianState } from '../minigames/meridian/sim.ts';
import { edgeCapacity } from '../minigames/meridian/generate.ts';
import { GAUGE_STICK_TICKS, type DropState, type PillRefiningState } from '../minigames/pillRefining.ts';
import { pulseWave, type QiGatheringState } from '../minigames/qiGathering.ts';
import { GLYPH_HANZI, RELATION_HANZI, type GlyphSet, type VerseRelation } from '../minigames/scripture/glyphs.ts';
import type { ScriptureState } from '../minigames/scripture/sim.ts';
import { sessionClock, sessionDone, sessionScore, type MinigameSession } from '../minigames/session.ts';
import { perceiveTrial, type PerceivedTrial, type TrialState } from '../qiyu/trial.ts';
import type { ContentDB, HeatPhase, HiddenFlawKind, ItemInstanceId, Meridian, RunSaveState } from '../schema/index.ts';
import { perceiveItemById } from './perceive.ts';

interface Common {
  readonly tier: number;
  readonly clock: number;
  readonly done: boolean;
  /** The live score in [0, 1]. (`sessionHash` fingerprints the whole session for risk R3.) */
  readonly score: number;
}

export interface PerceivedQiGathering extends Common {
  readonly kind: 'qi_gathering';
  readonly tick: number;
  readonly duration: number;
  /** The spirit-vein pulse, −1 (trough) … +1 (crest). */
  readonly wave: number;
  readonly events: readonly { readonly tick: number; readonly kind: 'trough' | 'crest'; readonly matched: boolean }[];
  readonly band: number;
  readonly holding: boolean;
  /** Lung meter 0..1 and the Deep Draw threshold on it. */
  readonly fill: number;
  readonly threshold: number;
  /** Backlash as a share of the catastrophe limit. */
  readonly backlash: number;
  readonly lastBreath: QiGatheringState['lastBreath'];
  readonly catastrophic: boolean;
}

export interface PerceivedBodyTempering extends Common {
  readonly kind: 'body_tempering';
  readonly tick: number;
  readonly endTick: number;
  readonly prompts: readonly { readonly tick: number; readonly end: number; readonly kind: 'tap' | 'hold'; readonly judgement: Judgement }[];
  readonly perfectWindow: number;
  readonly goodWindow: number;
  /** Tension −1..1 of the tear limit; null when no hold is in progress. */
  readonly tension: number | null;
  readonly holding: number | null;
  readonly tears: number;
  readonly lastJudged: BodyTemperingState['lastJudged'];
}

export interface PerceivedPillRefining extends Common {
  readonly kind: 'pill_refining';
  readonly tick: number;
  /** What the gauge shows (a sticking gauge lies). */
  readonly gauge: number;
  readonly blowoutHeat: number;
  readonly phases: readonly HeatPhase[];
  readonly phase: number;
  readonly phaseTick: number;
  readonly drops: readonly DropState[];
  readonly herbs: readonly { readonly item: string; readonly qty: number }[];
  /** Ticks left to drop this phase's herb (null while out of band or nothing to drop), of `dropWindowTicks`. */
  readonly dropWindowLeft: number | null;
  readonly dropWindowTicks: number;
  /** Dross as a share of the most the session tolerates. */
  readonly dross: number;
  readonly smoke: 'none' | 'clean' | 'ash';
  readonly gaugeStuck: boolean;
  readonly blowout: boolean;
}

export interface PerceivedMeridianCirculation extends Common {
  readonly kind: 'meridian_circulation';
  readonly purpose: 'clear' | 'breakthrough';
  /** The meridians a clear eases (empty for a breakthrough). */
  readonly targets: readonly Meridian[];
  readonly nodes: readonly { readonly x: number; readonly y: number; readonly blockage: boolean }[];
  readonly edges: readonly {
    readonly a: number;
    readonly b: number;
    readonly meridian: Meridian;
    readonly impassable: boolean;
    readonly fragile: boolean;
    readonly uses: number;
    readonly capacity: number;
  }[];
  readonly route: readonly number[];
  readonly moves: number;
  readonly moveLimit: number;
  readonly cracks: readonly Meridian[];
  readonly outcome: MeridianState['outcome'];
}

export interface PerceivedScriptureStudy extends Common {
  readonly kind: 'scripture_study';
  readonly set: GlyphSet;
  readonly size: number;
  readonly glyphs: readonly { readonly id: number; readonly hanzi: string }[];
  readonly cells: readonly (number | null)[];
  readonly origin: ScriptureState['origin'];
  readonly marks: readonly { readonly a: number; readonly b: number; readonly rel: VerseRelation; readonly hanzi: string }[];
  readonly smudges: ScriptureState['smudges'];
  readonly mistakes: number;
  readonly mistakesAllowed: number;
  readonly hintsLeft: number;
  readonly marked: number | null;
  readonly wrongMarks: readonly number[];
  readonly shimmerRows: readonly number[];
  readonly vermilionRow: number | null;
  readonly outcome: ScriptureState['outcome'];
}

export type PerceivedSession =
  | PerceivedQiGathering
  | PerceivedBodyTempering
  | PerceivedPillRefining
  | PerceivedMeridianCirculation
  | PerceivedScriptureStudy
  | PerceivedInheritanceTrial;

/** The Mirror of the Drowned Moon (core/qiyu/trial.ts): shown strokes only. */
export interface PerceivedInheritanceTrial extends Common, PerceivedTrial {
  readonly kind: 'inheritance_trial';
}

/** How well the disciple reads one instance's flaw: none, suspicion, or the flaw itself. */
function sense(run: RunSaveState, content: ContentDB, id: ItemInstanceId, kind: HiddenFlawKind): 'none' | 'suspect' | 'know' {
  const seen = perceiveItemById(run, content, id);
  const known = content.knowledge.all.some((k) => run.world.knowledge.includes(k.id) && k.scrutinyBonus?.flaws.includes(kind));
  if (seen?.verdict === 'flawed') return 'know';
  return seen?.verdict === 'suspicious' || known ? 'suspect' : 'none';
}

const ratio = (n: number, d: number): number => (d > 0 ? Math.min(1, Math.max(0, n / d)) : 0);

export function perceiveSession(session: MinigameSession, run: RunSaveState, content: ContentDB): PerceivedSession {
  const common: Common = {
    tier: session.tier,
    clock: sessionClock(session),
    done: sessionDone(session),
    score: sessionScore(session),
  };
  switch (session.kind) {
    case 'qi_gathering': {
      const s = session.state as QiGatheringState;
      return {
        ...common,
        kind: 'qi_gathering',
        tick: s.tick,
        duration: s.params.durationTicks,
        wave: pulseWave(s.pulses, s.tick) / SIN_ONE,
        events: s.events.map((e, i) => ({ tick: e.tick, kind: e.kind, matched: s.matched.includes(i) })),
        band: s.params.harmonyBand,
        holding: s.holding,
        fill: ratio(s.fill, 10_000),
        threshold: ratio(s.threshold, 10_000),
        backlash: ratio(s.backlash, s.params.backlashLimit),
        lastBreath: s.lastBreath,
        catastrophic: s.catastrophic,
      };
    }
    case 'body_tempering': {
      const s = session.state as BodyTemperingState;
      return {
        ...common,
        kind: 'body_tempering',
        tick: s.tick,
        endTick: s.endTick,
        prompts: s.prompts.map((p, i) => ({ tick: p.tick, end: p.end, kind: p.kind, judgement: s.judged[i] ?? 'pending' })),
        perfectWindow: s.params.perfectWindowTicks,
        goodWindow: s.params.goodWindowTicks,
        tension: s.hold ? Math.max(-1, Math.min(1, s.tension / Math.max(1, s.params.tensionLimit))) : null,
        holding: s.hold?.prompt ?? null,
        tears: s.tears,
        lastJudged: s.lastJudged,
      };
    }
    case 'pill_refining':
      return perceiveCauldron(session.state as PillRefiningState, common, run, content);
    case 'meridian_circulation': {
      const s = session.state as MeridianState;
      return {
        ...common,
        kind: 'meridian_circulation',
        purpose: s.ctx.purpose,
        targets: s.ctx.targets,
        nodes: s.puzzle.nodes.map((n) => ({ x: n.x, y: n.y, blockage: n.blockage })),
        edges: s.puzzle.edges.map((e, i) => ({
          a: e.a,
          b: e.b,
          meridian: e.meridian,
          impassable: e.impassable,
          fragile: e.fragile,
          uses: s.uses[i] ?? 0,
          capacity: edgeCapacity(e, s.puzzle.capacity),
        })),
        route: s.route,
        moves: s.moves,
        moveLimit: s.puzzle.moveLimit,
        cracks: s.cracks,
        outcome: s.outcome,
      };
    }
    case 'scripture_study':
      return perceiveLattice(session.state as ScriptureState, common, run, content);
    case 'inheritance_trial':
      return { ...common, ...perceiveTrial(session.state as TrialState), kind: 'inheritance_trial' };
  }
}

function perceiveCauldron(s: PillRefiningState, common: Common, run: RunSaveState, content: ContentDB): PerceivedPillRefining {
  const last = s.lastDrop;
  const herb = last ? s.herbs[last.herb] : undefined;
  const fresh = last !== null && s.tick - last.tick < GAUGE_STICK_TICKS;
  const flawed = (kind: HiddenFlawKind): boolean => fresh && herb !== undefined && herb.flaws.includes(kind);
  const senses = (kind: HiddenFlawKind): boolean => herb !== undefined && sense(run, content, herb.instance, kind) !== 'none';
  const stuck = flawed('rotten_binder');
  const phase = s.phases[s.phase];
  const windowLeft =
    phase && phase.dropHerb !== null && s.drops[s.phase] === 'pending' && s.inBandSince !== null
      ? Math.max(0, s.inBandSince + s.params.dropWindowTicks - s.tick)
      : null;
  return {
    ...common,
    kind: 'pill_refining',
    tick: s.tick,
    gauge: stuck && last ? last.heat : s.heat,
    blowoutHeat: s.params.blowoutHeat,
    phases: s.phases,
    phase: s.phase,
    phaseTick: s.phaseTick,
    drops: s.drops,
    herbs: s.herbs.map((h) => ({ item: h.item, qty: h.qty })),
    dropWindowLeft: windowLeft,
    dropWindowTicks: s.params.dropWindowTicks,
    dross: ratio(s.dross, s.maxDross),
    smoke: !fresh ? 'none' : flawed('heavy_metal') && senses('heavy_metal') ? 'ash' : 'clean',
    gaugeStuck: stuck && senses('rotten_binder'),
    blowout: s.blowout,
  };
}

function perceiveLattice(s: ScriptureState, common: Common, run: RunSaveState, content: ContentDB): PerceivedScriptureStudy {
  const seen = s.flaw && s.tamperRow !== null && !s.marked?.correct ? sense(run, content, s.ctx.copy, s.flaw) : 'none';
  const tamper = s.tamperRow ?? 0;
  // The decoy is fixed by the shown verses, so it never moves within a reading.
  const decoyOffset = 1 + (s.marks.reduce((n, m) => n + m.a + m.b, 0) % Math.max(1, s.size - 1));
  const shimmer = seen === 'suspect' ? [tamper, (tamper + decoyOffset) % s.size].sort((a, b) => a - b) : [];
  return {
    ...common,
    kind: 'scripture_study',
    set: s.set,
    size: s.size,
    glyphs: s.glyphs.map((id) => ({ id, hanzi: GLYPH_HANZI[s.set][id] ?? '?' })),
    cells: s.cells,
    origin: s.origin,
    marks: s.marks.map((m) => ({ a: m.a, b: m.b, rel: m.rel, hanzi: RELATION_HANZI[m.rel] })),
    smudges: s.smudges,
    mistakes: s.mistakes,
    mistakesAllowed: s.params.mistakesAllowed,
    hintsLeft: s.hintsLeft,
    marked: s.marked?.correct ? s.marked.row : null,
    wrongMarks: s.wrongMarks,
    shimmerRows: shimmer,
    vermilionRow: seen === 'know' ? tamper : null,
    outcome: s.outcome,
  };
}
