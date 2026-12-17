/**
 * @module core/run/battleStub
 * M1 stand-in for the stance-and-telegraph battle (docs/05; the real engine is
 * M3). A `start_battle` effect resolves at once from a power comparison rolled
 * on the 'combat' stream:
 *
 *   power  = attack + defense + qiAttack + qiDefense + maxHp/10 (player × HP share)
 *   P(win) = clamp(0.5 × playerPower / enemyPower, 0.1, 0.95)
 *
 * Victory pays the encounter's `rewards` plus enemy loot (rolled on 'loot');
 * defeat applies `defeatEffects`. A LETHAL defeat in M1 leaves the disciple for
 * dead (injury +2) rather than ending the run; M3 turns it into `killed`.
 * Either way HP drops by a rolled share of max HP (floored at 1 out of battle).
 */
import { deriveCharacterStats } from '../character/derive.ts';
import { emit, roll, type EffectContext } from '../rules/context.ts';
import type { CombatStats, Effect, EncounterId, RunSaveState } from '../schema/index.ts';

export type EffectApplier = (effects: readonly Effect[]) => void;

/** Lethal-defeat stand-in until M3 (docs/04 §6.7). */
export const STUB_LETHAL_DEFEAT: Effect = { kind: 'setback', setback: 'injury', amount: 2, cause: 'left for dead' };

const powerOf = (s: Pick<CombatStats, 'attack' | 'defense' | 'qiAttack' | 'qiDefense' | 'maxHp'>): number =>
  s.attack + s.defense + s.qiAttack + s.qiDefense + s.maxHp / 10;

export function resolveStubBattle(
  draft: RunSaveState,
  ctx: EffectContext,
  encounter: EncounterId,
  apply: EffectApplier,
): void {
  const enc = ctx.content.encounters.get(encounter);
  emit(ctx, { type: 'battle_started', encounter, arena: enc.arena });

  const d = deriveCharacterStats(draft, ctx.content);
  const hpShare = Math.min(1, Math.max(0, draft.character.hp / d.max_hp));
  const player =
    powerOf({ attack: d.attack, defense: d.defense, qiAttack: d.qi_attack, qiDefense: d.qi_defense, maxHp: d.max_hp }) *
    (0.5 + 0.5 * hpShare);
  let enemy = 0;
  for (const slot of enc.enemies) enemy += powerOf(ctx.content.enemies.get(slot.enemy).stats);
  const pWin = Math.min(0.95, Math.max(0.1, enemy > 0 ? (0.5 * player) / enemy : 0.95));

  const { won, hpLossPct } = roll(draft, 'combat', (rng) => {
    const w = rng.chance(pWin);
    return { won: w, hpLossPct: w ? rng.int(10, 35) : rng.int(40, 70) };
  });
  draft.character.hp = Math.max(1, draft.character.hp - Math.round((d.max_hp * hpLossPct) / 100));

  if (won) {
    draft.stats.battlesWon += 1;
    emit(ctx, { type: 'battle_ended', outcome: 'victory' });
    apply(enc.rewards);
    const loot: Effect[] = [];
    roll(draft, 'loot', (rng) => {
      for (const slot of enc.enemies) {
        for (const entry of ctx.content.enemies.get(slot.enemy).loot) {
          if (!rng.chance(entry.chance)) continue;
          const qty = rng.range(entry.qty);
          loot.push(
            entry.flaws
              ? { kind: 'give_item', item: entry.item, qty, source: 'loot', flaws: entry.flaws }
              : { kind: 'give_item', item: entry.item, qty, source: 'loot' },
          );
        }
      }
    });
    apply(loot);
  } else {
    draft.stats.battlesLost += 1;
    emit(ctx, { type: 'battle_ended', outcome: 'defeat' });
    apply(enc.defeatEffects);
    if (enc.lethal) apply([STUB_LETHAL_DEFEAT]);
  }
}
