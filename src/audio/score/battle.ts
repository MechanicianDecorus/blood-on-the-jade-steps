/**
 * @module audio/score/battle
 * What a battle sounds like (docs/02 §10, docs/05 §9, docs/08 M3), as pure
 * data the director renders and schedules:
 *
 * - `battleCues` turns one dispatch's BattleEvents into strike cues: a parry
 *   clang on a counter (a duller one on a mitigation), a Qi burst for
 *   elemental blows and Qi shifts, a talisman ignition when a belt item is
 *   used, and an impact thud per landed blow. Timing mirrors the stage's beat
 *   choreography (`engine/feel/beats.ts` `TIMING`, pinned equal by a test) and
 *   is held back by each hit-stop exactly as the stage clock is, so the clang
 *   lands on the frame the sparks fly.
 * - `battleTension` reads the perceived battle (never hidden truth) for the
 *   score: low HP, a heavy blow aimed at the hero, a lethal fight and the
 *   number of foes raise it. `drumPulse` turns tension into the war drum's
 *   beat: slower and softer when calm, quick and doubled when desperate.
 */
import type { PerceivedBattle } from '../../core/scrutiny/perceiveBattle.ts';
import type { BattleEvent, CombatantId, ElementTag } from '../../core/schema/index.ts';
import type { StrikePatch } from '../patches/strike.ts';

export interface StrikeCue {
  readonly patch: StrikePatch;
  /** Seconds after the batch starts. */
  readonly delay: number;
  readonly gain: number;
  /** Pitch scale (1 = the patch's own). */
  readonly pitch: number;
  readonly pan: number;
}

/** What the cue table needs to know about the battle as it stood before the batch. */
export interface BattleSoundContext {
  /** Allies stand right, enemies left (docs/05 §9): sound pans the same way. */
  readonly sideOf: (id: CombatantId) => 'allies' | 'enemies' | undefined;
  /** Whether the actor's shown telegraph was a heavy blow (a deeper thud). */
  readonly heavy: (id: CombatantId) => boolean;
}

/** The stage's choreography timing in seconds (mirrors `engine/feel/beats.ts`). */
export const BATTLE_TIMING = { windup: 0.2, action: 0.62, counterShot: 0.9, declare: 0.32, gap: 0.08 } as const;

/** Hit-stop lengths in seconds and the catch-up rate (mirror `engine/feel/clock.ts`). */
export const BATTLE_STOPS = { hit: 0.09, counter: 0.14, heavyExtra: 0.05, catchUp: 1.15 } as const;

interface Stop {
  readonly at: number;
  readonly seconds: number;
}

/**
 * Real seconds until the stage clock reaches `at`, given the hit-stops before
 * it: each stop holds the clock, which then runs at 1.15× until it has caught
 * up (the stage's `advanceFeelClock`). Stops at one instant do not add up.
 */
export function stageToReal(stops: readonly Stop[], at: number): number {
  const rate = BATTLE_STOPS.catchUp;
  let clock = 0;
  let real = 0;
  let debt = 0;
  const advance = (to: number) => {
    const span = Math.max(0, to - clock);
    const catchSpan = (rate * debt) / (rate - 1);
    if (span <= catchSpan) {
      real += span / rate;
      debt -= (span / rate) * (rate - 1);
    } else {
      real += debt / (rate - 1) + (span - catchSpan);
      debt = 0;
    }
    clock = Math.max(clock, to);
  };
  const sorted = [...stops].sort((a, b) => a.at - b.at);
  for (let i = 0; i < sorted.length; i++) {
    const st = sorted[i];
    if (!st || st.at >= at) break;
    let hold = st.seconds;
    while (sorted[i + 1]?.at === st.at) hold = Math.max(hold, sorted[++i]?.seconds ?? 0);
    advance(st.at);
    real += hold;
    debt += hold;
  }
  advance(at);
  return real;
}

const PAN = 0.45;
const QI_ELEMENTS: ReadonlySet<ElementTag> = new Set(['fire', 'water', 'lightning', 'ice', 'venom']);

export function battleCues(events: readonly BattleEvent[], ctx: BattleSoundContext): StrikeCue[] {
  const raw: StrikeCue[] = [];
  const stops: Stop[] = [];
  let cursor = 0;
  let impact = 0;
  let hits = 0;
  let heavy = false;
  let countered = false;
  const pan = (id: CombatantId) => (ctx.sideOf(id) === 'enemies' ? -PAN : ctx.sideOf(id) === 'allies' ? PAN : 0);
  const push = (patch: StrikePatch, at: number, gain: number, pitch: number, who: CombatantId) => raw.push({ patch, delay: at, gain, pitch, pan: pan(who) });
  const stop = (at: number, seconds: number) => stops.push({ at, seconds });
  const start = (who: CombatantId) => {
    heavy = ctx.heavy(who);
    hits = 0;
    countered = false;
    impact = cursor + BATTLE_TIMING.windup;
    cursor += BATTLE_TIMING.action;
  };
  const extend = (seconds: number) => {
    cursor = Math.max(cursor, impact + seconds);
  };

  for (const e of events) {
    switch (e.kind) {
      case 'intent_declared':
        cursor += BATTLE_TIMING.declare;
        break;
      case 'technique':
      case 'basic_attack':
      case 'intent_executed':
        start(e.actor);
        break;
      case 'item_used':
        push('ignite', cursor + BATTLE_TIMING.windup * 0.5, 0.5, 1, e.actor);
        impact = cursor + BATTLE_TIMING.windup;
        cursor += BATTLE_TIMING.action;
        break;
      case 'counter':
        if (e.outcome === 'counter') {
          countered = true;
          push('clang', impact, 0.72, 1, e.defender);
          stop(impact, BATTLE_STOPS.counter);
          extend(BATTLE_TIMING.counterShot);
        } else if (e.outcome === 'mitigate') {
          push('clang', impact, 0.38, 0.72, e.defender);
        }
        break;
      case 'damage': {
        const at = impact + hits * BATTLE_TIMING.gap;
        hits++;
        const big = heavy || e.posture >= 25;
        if (QI_ELEMENTS.has(e.element)) push('qi', at, big ? 0.6 : 0.45, big ? 0.85 : 1, e.target);
        push('impact', at, big ? 0.7 : 0.5, big ? 0.78 : 1 + ((hits - 1) % 3) * 0.06, e.target);
        if (!countered) stop(at, BATTLE_STOPS.hit + (big ? BATTLE_STOPS.heavyExtra : 0));
        extend(0.3);
        break;
      }
      case 'posture_broken':
        push('drum', impact + 0.05, 0.75, 0.8, e.target);
        push('clang', impact + 0.05, 0.3, 0.6, e.target);
        stop(impact + 0.05, BATTLE_STOPS.hit + BATTLE_STOPS.heavyExtra);
        extend(0.7);
        break;
      case 'stance_shifted':
        if (e.backlash > 0) push('qi', cursor, 0.55, 0.7, e.actor);
        cursor += BATTLE_TIMING.gap;
        break;
      case 'backlash':
        push('qi', cursor, 0.55, 0.7, e.target);
        cursor += BATTLE_TIMING.gap;
        break;
      case 'phantom_revealed':
        cursor += BATTLE_TIMING.gap;
        break;
      case 'defeated':
        extend(0.8);
        break;
      case 'flee':
        cursor += BATTLE_TIMING.declare;
        break;
      default:
        break;
    }
  }
  return raw.map((c) => ({ ...c, delay: Math.round(stageToReal(stops, c.delay) * 1000) / 1000 })).sort((a, b) => a.delay - b.delay);
}

/** Battle tension 0–1 for the score, from what the player can see. */
export function battleTension(battle: PerceivedBattle): number {
  const hero = battle.combatants.find((c) => c.kind === 'protagonist');
  if (!hero) return 0;
  const hp = Math.max(0, hero.hp) / Math.max(1, hero.stats.maxHp);
  const foes = battle.combatants.filter((c) => c.side === 'enemies' && !c.defeated);
  const aimed = foes.filter((c) => c.telegraph?.targets.includes(hero.id));
  const heavyIncoming = aimed.some((c) => c.telegraph?.class === 'heavy' && c.telegraph.chargeLeft <= 1);
  let t = 0.18 + (1 - hp) * 0.5;
  if (heavyIncoming) t += 0.18;
  else if (aimed.length > 0) t += 0.06;
  t += Math.min(2, Math.max(0, foes.length - 1)) * 0.06;
  if (battle.lethal) t += 0.1;
  return Math.round(Math.min(1, Math.max(0, t)) * 1000) / 1000;
}

/** The war drum for a tension: seconds between beats, level, and whether beats double. */
export function drumPulse(tension: number): { readonly interval: number; readonly gain: number; readonly double: boolean; readonly pitch: number } {
  const t = Math.min(1, Math.max(0, tension));
  return { interval: 1.7 - 0.95 * t, gain: 0.16 + 0.22 * t, double: t >= 0.6, pitch: 0.92 + 0.16 * t };
}
