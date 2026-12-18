/**
 * @module core/combat/ai
 * Intent choice for AI combatants (docs/05 §5.2): `sequence` loops,
 * `weighted` draws from the pool, `rules` pools every matching rule's intent
 * and otherwise uses `fallback`. Conditions read only what a duellist sees:
 * the target's stance and how long it has been held, its Qi and the AI's own
 * HP and posture. Sealed combatants cannot declare qi or chant intents.
 * Allies run the same profiles with the sides flipped.
 */
import type { Rng } from '../rng/prng.ts';
import type {
  AiCondition,
  BattleState,
  CombatantId,
  CombatantState,
  ContentDB,
  EnemyDef,
  IntentDef,
  IntentId,
  TargetRule,
  WeightedIntent,
} from '../schema/index.ts';
import { frontRow, hasStatus, living, otherSide, protagonist, ratio } from './stats.ts';

/** The enemy profile an AI combatant fights with (allies: their rival combatant profile). */
export function aiProfile(content: ContentDB, c: CombatantState): EnemyDef | undefined {
  if (c.ref.kind === 'enemy') return content.enemies.find(c.ref.enemy);
  if (c.ref.kind === 'ally') {
    const rival = content.rivals.find(c.ref.npc);
    return rival ? content.enemies.find(rival.combatant) : undefined;
  }
  return undefined;
}

/** Whom an AI watches: the protagonist when it is an opponent, else the first living opponent. */
export function watchedOpponent(battle: BattleState, self: CombatantState): CombatantState | undefined {
  const foes = living(battle, otherSide(self.side));
  const hero = protagonist(battle);
  return hero && !hero.defeated && hero.side !== self.side ? hero : foes[0];
}

export function conditionHolds(battle: BattleState, self: CombatantState, when: AiCondition): boolean {
  const target = watchedOpponent(battle, self);
  switch (when.kind) {
    case 'self_hp_below':
      return ratio(self.hp, self.stats.maxHp) < when.ratio;
    case 'self_posture_below':
      return ratio(self.posture, self.stats.maxPosture) < when.ratio;
    case 'target_stance':
      return target !== undefined && target.stance === when.stance && target.stanceHeldTurns >= when.heldTurns;
    case 'target_qi_below':
      return target !== undefined && ratio(target.qi, target.stats.maxQi) < when.ratio;
    case 'turn_multiple':
      return when.every > 0 && self.turnsTaken % when.every === when.offset;
    default:
      return false;
  }
}

const SEALED_CLASSES = new Set(['qi', 'chant']);

function usable(content: ContentDB, self: CombatantState, id: IntentId): boolean {
  const def = content.intents.find(id);
  if (!def) return false;
  return !(hasStatus(self, 'sealed') && SEALED_CLASSES.has(def.class));
}

function drawWeighted(content: ContentDB, self: CombatantState, pool: readonly WeightedIntent[], rng: Rng): IntentId | null {
  const options = pool.filter((p) => p.weight > 0 && usable(content, self, p.intent));
  if (options.length === 0) return null;
  return rng.weighted(options, (p) => p.weight).intent;
}

/** The next intent, or null when nothing can be declared (sealed with only Qi arts). */
export function chooseIntent(battle: BattleState, self: CombatantState, profile: EnemyDef, content: ContentDB, rng: Rng): IntentId | null {
  const ai = profile.ai;
  switch (ai.kind) {
    case 'sequence': {
      if (ai.sequence.length === 0) return null;
      const id = ai.sequence[self.aiStep % ai.sequence.length] as IntentId;
      if (!usable(content, self, id)) return null;
      self.aiStep += 1;
      return id;
    }
    case 'weighted':
      return drawWeighted(content, self, ai.pool, rng);
    case 'rules': {
      const matched: WeightedIntent[] = ai.rules
        .filter((r) => conditionHolds(battle, self, r.when))
        .map((r) => ({ intent: r.intent, weight: r.weight }));
      return drawWeighted(content, self, matched, rng) ?? drawWeighted(content, self, ai.fallback, rng);
    }
    default:
      return null;
  }
}

/**
 * Resolves a TargetRule from `self`'s point of view. `chosen` (player picks)
 * is honoured when legal; AI single-target picks prefer the protagonist,
 * else draw on `rng`.
 */
export function pickTargets(
  battle: BattleState,
  self: CombatantState,
  rule: TargetRule,
  rng: Rng | null,
  chosen: readonly CombatantId[] = [],
): CombatantId[] {
  const foes = living(battle, otherSide(self.side));
  const friends = living(battle, self.side);
  switch (rule) {
    case 'self':
      return [self.id];
    case 'all_enemies':
      return foes.map((c) => c.id);
    case 'front_row_enemies':
      return frontRow(battle, otherSide(self.side)).map((c) => c.id);
    case 'all_allies':
      return friends.map((c) => c.id);
    case 'single_ally': {
      const pick = friends.find((c) => c.id === chosen[0]);
      if (pick) return [pick.id];
      const weakest = [...friends].sort((a, b) => ratio(a.hp, a.stats.maxHp) - ratio(b.hp, b.stats.maxHp))[0];
      return weakest ? [weakest.id] : [];
    }
    case 'single_enemy': {
      const pick = foes.find((c) => c.id === chosen[0]);
      if (pick) return [pick.id];
      if (chosen.length > 0 && rng === null) return [];
      const hero = foes.find((c) => c.ref.kind === 'protagonist');
      if (hero) return [hero.id];
      if (foes.length === 0) return [];
      return [(rng ? rng.pick(foes) : (foes[0] as CombatantState)).id];
    }
    default:
      return [];
  }
}

/** The other intents this combatant could have shown (phantom faces, docs/05 §5.3). */
export function phantomFaces(profile: EnemyDef, truth: IntentDef): IntentId[] {
  return [...new Set(profile.intents)].filter((id) => id !== truth.id);
}
