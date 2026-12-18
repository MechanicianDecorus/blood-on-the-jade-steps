/**
 * @module engine/feel/beats
 * Choreography for one batch of battle events (docs/05 §9, docs/08 M3 feel
 * v1). The core resolves a command and every enemy turn after it at once; the
 * scene replays that batch as timed beats: the actor winds up and lunges, the
 * blow lands (hit-stop, trauma, ink or vermilion sparks, a number), a
 * Counter-Art cuts to the counter shot, a posture break shudders and pops 崩,
 * a Qi-deviation backlash bleeds the screen edge red. Pure: events in, beats
 * out; `heavy` and side lookups come from the battle as perceived before the
 * batch (the shown face only, never the truth behind a telegraph).
 */
import type { BattleEvent, CombatantId, ElementTag, IntentClass, Side, StatusId } from '../../core/schema/index.ts';
import { HIT_STOP_MS } from './clock.ts';

export type SparkPalette = 'ink' | 'vermilion' | 'qi' | 'gold' | 'jade';
export type PopTone = 'damage' | 'heavy' | 'posture' | 'heal' | 'break' | 'counter' | 'status' | 'note';
export type BeatAnim = 'attack' | 'hurt' | 'stagger' | 'cast';
export type ShotCue = 'command' | 'counter' | 'establishing';

export type Beat =
  | { readonly at: number; readonly kind: 'anim'; readonly actor: CombatantId; readonly anim: BeatAnim; readonly seconds: number; readonly lunge: number }
  | { readonly at: number; readonly kind: 'hitstop'; readonly ms: number }
  | { readonly at: number; readonly kind: 'trauma'; readonly amount: number }
  | { readonly at: number; readonly kind: 'sparks'; readonly target: CombatantId; readonly palette: SparkPalette; readonly count: number }
  | { readonly at: number; readonly kind: 'pop'; readonly target: CombatantId; readonly text: string; readonly tone: PopTone }
  | { readonly at: number; readonly kind: 'shot'; readonly shot: ShotCue; readonly seconds: number; readonly focus: CombatantId }
  | { readonly at: number; readonly kind: 'shudder'; readonly target: CombatantId; readonly seconds: number }
  | { readonly at: number; readonly kind: 'vignette'; readonly amount: number }
  | { readonly at: number; readonly kind: 'fade'; readonly target: CombatantId };

/** What the choreographer needs to know about the battle before the batch. */
export interface BeatContext {
  readonly sideOf: (id: CombatantId) => Side | undefined;
  /** The class of the telegraph the actor showed, if any (its shown face). */
  readonly shownClass: (id: CombatantId) => IntentClass | undefined;
  readonly protagonist: CombatantId | null;
}

/** Seconds: wind-up to impact, and how long an action holds the stage. */
export const TIMING = { windup: 0.2, action: 0.62, counterShot: 0.9, declare: 0.32, gap: 0.08 } as const;

const STATUS_GLYPH: Readonly<Record<StatusId, string>> = {
  bleed: '血',
  poison: '毒',
  burn: '焚',
  chill: '寒',
  shock: '雷',
  stagger: '崩',
  sealed: '封',
  guarded: '守',
  focused: '凝',
  slowed: '滞',
};

const QI_ELEMENTS: ReadonlySet<ElementTag> = new Set(['fire', 'water', 'lightning', 'ice', 'venom']);

export function choreograph(events: readonly BattleEvent[], ctx: BeatContext): Beat[] {
  const beats: Beat[] = [];
  let cursor = 0;
  let impact = 0;
  let heavy = false;
  let hits = 0;
  let countered = false;
  const startAction = (who: CombatantId, anim: BeatAnim, lunge: number) => {
    heavy = ctx.shownClass(who) === 'heavy';
    hits = 0;
    countered = false;
    beats.push({ at: cursor, kind: 'anim', actor: who, anim, seconds: TIMING.action, lunge });
    impact = cursor + TIMING.windup;
    cursor += TIMING.action;
  };
  const extend = (seconds: number) => {
    cursor = Math.max(cursor, impact + seconds);
  };

  for (const e of events) {
    switch (e.kind) {
      case 'intent_declared':
        beats.push({ at: cursor, kind: 'anim', actor: e.actor, anim: 'cast', seconds: TIMING.declare, lunge: 0 });
        beats.push({ at: cursor, kind: 'sparks', target: e.actor, palette: 'qi', count: 6 });
        cursor += TIMING.declare;
        break;
      case 'technique':
      case 'basic_attack':
        startAction(e.actor, 'attack', ctx.sideOf(e.actor) === 'enemies' ? 1 : -1);
        break;
      case 'intent_executed':
        startAction(e.actor, 'attack', ctx.sideOf(e.actor) === 'enemies' ? 1 : -1);
        break;
      case 'item_used':
        beats.push({ at: cursor, kind: 'anim', actor: e.actor, anim: 'cast', seconds: TIMING.action, lunge: 0 });
        beats.push({ at: cursor + TIMING.windup, kind: 'sparks', target: e.actor, palette: 'gold', count: 14 });
        impact = cursor + TIMING.windup;
        cursor += TIMING.action;
        break;
      case 'phantom_revealed':
        beats.push({ at: cursor, kind: 'pop', target: e.actor, text: '幻', tone: 'note' });
        beats.push({ at: cursor, kind: 'sparks', target: e.actor, palette: 'qi', count: 10 });
        cursor += TIMING.gap;
        break;
      case 'counter': {
        if (e.outcome === 'counter') {
          countered = true;
          beats.push({ at: impact, kind: 'shot', shot: 'counter', seconds: TIMING.counterShot, focus: e.attacker });
          beats.push({ at: impact, kind: 'hitstop', ms: HIT_STOP_MS.counter });
          beats.push({ at: impact, kind: 'trauma', amount: 0.45 });
          beats.push({ at: impact, kind: 'sparks', target: e.defender, palette: 'vermilion', count: 22 });
          beats.push({ at: impact, kind: 'pop', target: e.defender, text: '反', tone: 'counter' });
          extend(TIMING.counterShot);
        } else if (e.outcome === 'mitigate') {
          beats.push({ at: impact, kind: 'sparks', target: e.defender, palette: 'jade', count: 8 });
        }
        break;
      }
      case 'damage': {
        const at = impact + hits * TIMING.gap;
        hits++;
        const big = heavy || e.posture >= 25;
        const ms = (countered ? HIT_STOP_MS.counter : HIT_STOP_MS.hit) + (big ? HIT_STOP_MS.heavyExtra : 0);
        if (!countered) beats.push({ at, kind: 'hitstop', ms });
        beats.push({ at, kind: 'anim', actor: e.target, anim: 'hurt', seconds: 0.36, lunge: 0 });
        beats.push({ at, kind: 'trauma', amount: big ? 0.38 : 0.2 });
        beats.push({ at, kind: 'sparks', target: e.target, palette: QI_ELEMENTS.has(e.element) ? 'qi' : 'ink', count: big ? 18 : 11 });
        if (e.amount > 0) beats.push({ at, kind: 'pop', target: e.target, text: `${e.amount}`, tone: big ? 'heavy' : 'damage' });
        else if (e.posture > 0) beats.push({ at, kind: 'pop', target: e.target, text: `势−${e.posture}`, tone: 'posture' });
        extend(0.3);
        break;
      }
      case 'posture_broken':
        beats.push({ at: impact + 0.05, kind: 'anim', actor: e.target, anim: 'stagger', seconds: 0.9, lunge: 0 });
        beats.push({ at: impact + 0.05, kind: 'shudder', target: e.target, seconds: 0.5 });
        beats.push({ at: impact + 0.05, kind: 'pop', target: e.target, text: '崩', tone: 'break' });
        beats.push({ at: impact + 0.05, kind: 'trauma', amount: 0.55 });
        beats.push({ at: impact + 0.05, kind: 'hitstop', ms: HIT_STOP_MS.hit + HIT_STOP_MS.heavyExtra });
        extend(0.7);
        break;
      case 'interrupted':
        beats.push({ at: impact + 0.1, kind: 'pop', target: e.target, text: '断', tone: 'break' });
        break;
      case 'status':
        beats.push({ at: impact + 0.12, kind: 'pop', target: e.target, text: STATUS_GLYPH[e.status], tone: 'status' });
        break;
      case 'backlash':
        beats.push({ at: cursor, kind: 'pop', target: e.target, text: `${e.amount}`, tone: 'heavy' });
        if (e.target === ctx.protagonist) beats.push({ at: cursor, kind: 'vignette', amount: 0.85 });
        beats.push({ at: cursor, kind: 'trauma', amount: 0.3 });
        cursor += TIMING.gap;
        break;
      case 'stance_shifted':
        beats.push({ at: cursor, kind: 'sparks', target: e.actor, palette: 'ink', count: 8 });
        if (e.backlash > 0) {
          beats.push({ at: cursor, kind: 'pop', target: e.actor, text: `${e.backlash}`, tone: 'heavy' });
          if (e.actor === ctx.protagonist) beats.push({ at: cursor, kind: 'vignette', amount: 0.85 });
        }
        cursor += TIMING.gap;
        break;
      case 'heal':
        beats.push({ at: impact + 0.1, kind: 'pop', target: e.target, text: `+${e.amount}`, tone: 'heal' });
        beats.push({ at: impact + 0.1, kind: 'sparks', target: e.target, palette: 'jade', count: 10 });
        break;
      case 'flow':
        if (e.stacks > 0) beats.push({ at: impact + 0.15, kind: 'pop', target: e.actor, text: `流${e.stacks}`, tone: 'note' });
        break;
      case 'defeated':
        beats.push({ at: impact + 0.35, kind: 'fade', target: e.target });
        extend(0.8);
        break;
      case 'flee':
        beats.push({ at: cursor, kind: 'pop', target: e.actor, text: e.success ? '遁' : '阻', tone: 'note' });
        cursor += TIMING.declare;
        break;
      case 'turn_began':
      case 'waited':
      case 'turn_skipped':
        break;
    }
  }
  return beats.sort((a, b) => a.at - b.at);
}

/** When the last beat of a batch has played out. */
export function choreographyLength(beats: readonly Beat[]): number {
  let end = 0;
  for (const b of beats) {
    const len = b.kind === 'anim' ? b.seconds : b.kind === 'shot' ? b.seconds : b.kind === 'shudder' ? b.seconds : 0.3;
    end = Math.max(end, b.at + len);
  }
  return end;
}
