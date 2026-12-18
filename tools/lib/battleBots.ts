/**
 * Battle policies for the headless bots (docs/05 §9). Like the run bots they
 * read ONLY the perceived battle (shown telegraphs, never the true intent).
 * A policy returns BattleCommands in priority order; a stance shift does not
 * end the turn, so the harness asks again and the policy then picks an action.
 *
 *   reader  the "perfect-read" bot: holds the stance that counters the next
 *           telegraph to land on it (else the one that mitigates), interrupts
 *           charging chants when it can, drinks a healing pill when low, then
 *           spends its action on the strongest usable technique
 *   random  picks uniformly among every legal command (shifts included)
 */
import type { BattleCommand, CounterOutcome, PerceivedBattle, PerceivedTelegraph, Rng, Stance } from '../../src/core/index.ts';
import { STANCES } from '../../src/core/schema/index.ts';

export type BattlePolicy = (b: PerceivedBattle, rng: Rng) => BattleCommand[];

const OUTCOME_RANK: Readonly<Record<CounterOutcome, number>> = { counter: 0, mitigate: 1, neutral: 2, exposed: 3 };

/** The telegraph that will land on the protagonist first (shown faces only). */
export function nextThreat(b: PerceivedBattle): PerceivedTelegraph | null {
  const me = b.player?.id;
  if (!me) return null;
  const order = b.timeline.map((t) => t.id);
  let best: { t: PerceivedTelegraph; at: number } | null = null;
  for (const c of b.combatants) {
    const t = c.telegraph;
    if (!t || c.defeated || !t.targets.includes(me)) continue;
    // A telegraph lands on its owner's (chargeLeft + 1)-th coming turn.
    let seen = -1;
    let at = Infinity;
    for (let i = 0; i < order.length; i++) {
      if (order[i] !== c.id) continue;
      seen += 1;
      if (seen === t.chargeLeft) {
        at = i;
        break;
      }
    }
    if (!best || at < best.at) best = { t, at };
  }
  return best?.t ?? null;
}

/** Best stance against a telegraph: counter, then mitigate, then neutral. */
export function answerStance(t: PerceivedTelegraph, current: Stance): Stance {
  let best: Stance = current;
  for (const s of STANCES) if (OUTCOME_RANK[t.vsStance[s]] < OUTCOME_RANK[t.vsStance[best]]) best = s;
  return best;
}

const firstFoe = (b: PerceivedBattle) => b.combatants.find((c) => c.side === 'enemies' && !c.defeated);

export const reader: BattlePolicy = (b) => {
  const p = b.player;
  if (!p || !p.myTurn) return [];
  const threat = nextThreat(b);
  const want = threat ? answerStance(threat, p.stance) : p.stance;
  if (want !== p.stance && threat && OUTCOME_RANK[threat.vsStance[want]] < OUTCOME_RANK[threat.vsStance[p.stance]]) {
    const hero = b.combatants.find((c) => c.id === p.id);
    if (hero && hero.qi >= p.shiftCost) return [{ kind: 'shift_stance', stance: want }];
  }
  const out: BattleCommand[] = [];
  const hero = b.combatants.find((c) => c.id === p.id);
  const foe = firstFoe(b);
  if (!hero || !foe) return [{ kind: 'wait' }];
  // A chant still charging can be broken.
  const chanting = b.combatants.find((c) => c.side === 'enemies' && !c.defeated && c.telegraph && c.telegraph.chargeLeft > 0 && c.telegraph.interruptible);
  if (chanting) {
    for (const t of p.techniques[p.stance]) if (t.usable && t.tags.includes('interrupt')) out.push({ kind: 'technique', technique: t.technique, targets: [chanting.id] });
    for (const i of p.belt) if (i.usable && i.kind === 'talisman' && /thunder/.test(i.def)) out.push({ kind: 'use_item', item: i.item, targets: [chanting.id] });
  }
  if (hero.hp / hero.stats.maxHp < 0.35) {
    for (const i of p.belt) if (i.usable && i.def === 'item.pill_blood_clotting') out.push({ kind: 'use_item', item: i.item, targets: [] });
  }
  const usable = p.techniques[p.stance].filter((t) => t.usable && !t.tags.includes('talisman'));
  usable.sort((a, b2) => b2.qiCost - a.qiCost);
  for (const t of usable) out.push({ kind: 'technique', technique: t.technique, targets: [foe.id] });
  for (const i of p.belt) if (i.usable && i.kind === 'talisman') out.push({ kind: 'use_item', item: i.item, targets: [foe.id] });
  out.push({ kind: 'basic_attack', target: foe.id }, { kind: 'wait' });
  return out;
};

export const randomPolicy: BattlePolicy = (b, rng) => {
  const p = b.player;
  if (!p || !p.myTurn) return [];
  const foes = b.combatants.filter((c) => c.side === 'enemies' && !c.defeated);
  const hero = b.combatants.find((c) => c.id === p.id);
  const options: BattleCommand[] = [{ kind: 'wait' }];
  for (const f of foes) options.push({ kind: 'basic_attack', target: f.id });
  if (hero && hero.qi >= p.shiftCost) for (const s of STANCES) if (s !== p.stance) options.push({ kind: 'shift_stance', stance: s });
  for (const t of p.techniques[p.stance]) if (t.usable && foes[0]) options.push({ kind: 'technique', technique: t.technique, targets: [rng.pick(foes).id] });
  for (const i of p.belt) if (i.usable && foes[0]) options.push({ kind: 'use_item', item: i.item, targets: [rng.pick(foes).id] });
  if (b.fleeable) options.push({ kind: 'flee' });
  return [...rng.shuffle(options), { kind: 'wait' }];
};

export const BATTLE_POLICIES = { reader, random: randomPolicy } as const;
