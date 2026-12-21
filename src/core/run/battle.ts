/**
 * @module core/run/battle
 * The run side of a battle (docs/05, docs/07 §5): `start_battle` spawns the
 * BattleState, `{type:'battle'}` commands drive it, belt pills and talismans
 * are spent from the run's inventory, and the end pays out: victory gives the
 * encounter's rewards and enemy loot (on 'loot'); a lethal defeat ends the run
 * ('killed'); a non-lethal one applies `defeatEffects`. A formal spar closes
 * its slot afterwards; an expedition resumes on victory and ends otherwise.
 * The protagonist's HP and Qi are written back to the character after every
 * step. All combat randomness runs on the 'combat' stream.
 */
import { protagonistCombatant, createBattle, PLAYER_ID } from '../combat/setup.ts';
import type { CombatEnv } from '../combat/env.ts';
import { activePlayer, castTechnique, endPlayerTurn, playerCommand, useBeltEffects } from '../combat/player.ts';
import { combatant, protagonist } from '../combat/stats.ts';
import { runUntilInput } from '../combat/turn.ts';
import { recordDuel } from '../narrative/assessmentHooks.ts';
import { emit, endRun, roll, type EffectContext } from '../rules/context.ts';
import { consumeInstance } from '../rules/inventory.ts';
import type { BattleCommand, BattleState, Effect, EncounterId, RunSaveState, SlotActivity } from '../schema/index.ts';
import { STANCES } from '../schema/index.ts';
import { ingestion, PILL_SATURATION } from './freeActions.ts';
import { endSlot } from './pipeline.ts';
import { findInstance } from './selectors.ts';
import { recordDeed } from '../samsara/deeds.ts';

/** Applies run Effects (the reducer's applyEffectsTo, passed in to keep rules → run acyclic). */
export type ApplyEffects = (effects: readonly Effect[]) => void;

const TERMINAL = new Set<BattleState['phase']>(['victory', 'defeat', 'fled']);

/** Runs `step` against the live battle with the 'combat' stream; then syncs, applies run effects and settles. */
function withCombat(draft: RunSaveState, ctx: EffectContext, apply: ApplyEffects, step: (battle: BattleState, env: CombatEnv) => string | null): string | null {
  const battle = draft.battle;
  if (!battle) return 'no battle in progress';
  const runEffects: Effect[] = [];
  const refused = roll(draft, 'combat', (rng) =>
    step(battle, {
      content: ctx.content,
      rng,
      emit: (event) => {
        if (event.kind === 'counter' && event.outcome === 'counter' && event.defender === PLAYER_ID) draft.stats.countersLanded += 1;
        emit(ctx, { type: 'battle', event });
      },
      runEffect: (e) => runEffects.push(e),
    }),
  );
  if (refused) return refused;
  if (runEffects.length > 0) {
    apply(runEffects);
    syncCaps(draft, ctx);
  }
  syncProtagonist(draft);
  if (TERMINAL.has(battle.phase)) finishBattle(draft, ctx, apply);
  return null;
}

/** Writes the protagonist combatant's HP/Qi back to the character. */
function syncProtagonist(draft: RunSaveState): void {
  const hero = draft.battle ? protagonist(draft.battle) : undefined;
  if (!hero) return;
  draft.character.hp = hero.hp;
  draft.character.qi = hero.qi;
}

/** `start_battle`: ignored while another battle runs or after the run ended. */
export function startBattle(draft: RunSaveState, ctx: EffectContext, encounter: EncounterId, apply: ApplyEffects, closesSlot: BattleState['closesSlot'] = null): void {
  if (draft.battle || draft.ended) return;
  const enc = ctx.content.encounters.get(encounter);
  draft.battle = createBattle(draft, ctx.content, encounter, closesSlot);
  emit(ctx, { type: 'battle_started', encounter, arena: enc.arena });
  withCombat(draft, ctx, apply, (battle, env) => {
    runUntilInput(battle, env);
    return null;
  });
}

function lootEffects(draft: RunSaveState, ctx: EffectContext, battle: BattleState): Effect[] {
  const loot: Effect[] = [];
  roll(draft, 'loot', (rng) => {
    for (const c of battle.combatants) {
      if (c.ref.kind !== 'enemy') continue;
      for (const entry of ctx.content.enemies.get(c.ref.enemy).loot) {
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
  return loot;
}

function finishBattle(draft: RunSaveState, ctx: EffectContext, apply: ApplyEffects): void {
  const battle = draft.battle;
  if (!battle) return;
  const outcome = battle.phase === 'victory' ? 'victory' : battle.phase === 'defeat' ? 'defeat' : 'fled';
  const enc = ctx.content.encounters.get(battle.encounter);
  draft.battle = null;
  emit(ctx, { type: 'battle_ended', outcome });
  if (outcome === 'victory') {
    draft.stats.battlesWon += 1;
    if (battle.closesSlot === 'formal_spar') draft.stats.sparsWon += 1;
    apply(enc.rewards);
    apply(lootEffects(draft, ctx, battle));
  } else if (outcome === 'defeat') {
    draft.stats.battlesLost += 1;
    if (enc.lethal) {
      if (enc.context === 'ambush') recordDeed(draft, 'ambush_death');
      endRun(draft, ctx, 'killed', `slain in battle (${enc.id})`);
      return;
    }
    draft.character.hp = Math.max(1, draft.character.hp);
    apply(enc.defeatEffects);
  }
  draft.character.hp = Math.max(1, draft.character.hp);
  if (draft.ended) return;
  continueAfter(draft, ctx, battle.closesSlot, outcome);
}

/** What the battle interrupted: a formal spar closes its slot; an expedition resumes or ends. */
function continueAfter(draft: RunSaveState, ctx: EffectContext, closes: SlotActivity | null, outcome: 'victory' | 'defeat' | 'fled'): void {
  // An Assessment duel hands its match back to the bracket (core/narrative/assessment.ts).
  if (recordDuel(draft, outcome)) return;
  if (closes) {
    endSlot(draft, ctx, closes);
    return;
  }
  const p = draft.pending;
  if (p?.kind !== 'expedition') return;
  if (outcome !== 'victory' || p.cursor >= p.nodes.length) {
    draft.pending = null;
    endSlot(draft, ctx, 'expedition');
  }
}

/** A belt pill or talisman, spent from the inventory. */
function useBelt(draft: RunSaveState, ctx: EffectContext, apply: ApplyEffects, cmd: Extract<BattleCommand, { kind: 'use_item' }>): string | null {
  const battle = draft.battle;
  if (!battle) return 'no battle in progress';
  const hero = activePlayer(battle);
  if (!hero) return 'wait for your turn';
  if (!draft.character.loadout.belt.includes(cmd.item)) return 'that item is not on your belt';
  const inst = findInstance(draft, cmd.item);
  if (!inst) return 'you do not have that item';
  const def = ctx.content.items.get(inst.def);
  const targets = Array.isArray(cmd.targets) ? cmd.targets : [];
  if (def.kind === 'talisman') {
    const tech = ctx.content.techniques.get(def.technique);
    if (!consumeInstance(draft, ctx, inst.id, 1)) return 'you do not have that item';
    const flaws = inst.flaws.flatMap((f) => f.consequences);
    const refused = withCombat(draft, ctx, apply, (b, env) => {
      const h = combatant(b, hero.id);
      if (!h) return 'wait for your turn';
      env.emit({ kind: 'item_used', actor: h.id, item: def.id });
      const r = castTechnique(b, env, h, tech, targets, true);
      if (r) return r;
      endPlayerTurn(b, env, h, tech.delayMult);
      return null;
    });
    if (!refused && flaws.length > 0) apply(flaws);
    return refused;
  }
  if (def.kind !== 'pill') return `${def.name} cannot be used in battle`;
  if (!def.combatEffects || def.combatEffects.length === 0) return `${def.name} does nothing in a fight`;
  const combatEffects = def.combatEffects;
  const saturated = draft.character.afflictions.toxicity >= PILL_SATURATION.atLeast;
  const taken = { flaws: inst.flaws, refined: inst.refined };
  if (!consumeInstance(draft, ctx, inst.id, 1)) return 'you do not have that item';
  apply(ingestion(draft, def, taken, saturated));
  syncCaps(draft, ctx);
  return withCombat(draft, ctx, apply, (b, env) => {
    const h = combatant(b, hero.id);
    if (!h) return 'wait for your turn';
    const r = useBeltEffects(b, env, h, def.id, 'self', combatEffects, targets);
    if (r) return r;
    endPlayerTurn(b, env, h, 1);
    return null;
  });
}

/** After run effects mid-battle (toxicity, injury): lowered maxima apply at once. */
function syncCaps(draft: RunSaveState, ctx: EffectContext): void {
  const hero = draft.battle ? protagonist(draft.battle) : undefined;
  if (!hero) return;
  const fresh = protagonistCombatant(draft, ctx.content);
  hero.stats = { ...hero.stats, maxQi: Math.min(hero.stats.maxQi, fresh.stats.maxQi), maxHp: Math.min(hero.stats.maxHp, fresh.stats.maxHp) };
  if (hero.kit) for (const s of STANCES) hero.kit.stanceStats[s] = { ...hero.kit.stanceStats[s], maxHp: hero.stats.maxHp, maxQi: hero.stats.maxQi };
  hero.qi = Math.min(hero.qi, hero.stats.maxQi);
  hero.hp = Math.max(Math.min(hero.hp, hero.stats.maxHp), hero.defeated ? 0 : 1);
}

/** `{type:'battle'}`: one BattleCommand from the player. */
export function battleCommand(draft: RunSaveState, ctx: EffectContext, cmd: BattleCommand, apply: ApplyEffects): string | null {
  const battle = draft.battle;
  if (!battle) return 'no battle in progress';
  if (!cmd || typeof cmd !== 'object' || typeof cmd.kind !== 'string') return 'unknown battle command';
  if (cmd.kind === 'use_item') return useBelt(draft, ctx, apply, cmd);
  const fleeable = ctx.content.encounters.get(battle.encounter).fleeable;
  return withCombat(draft, ctx, apply, (b, env) => playerCommand(b, env, cmd, fleeable));
}

/** A formal spar against a rival (docs/03 §3.2): the rival's spar encounter; the slot closes after. */
export function commitFormalSpar(draft: RunSaveState, ctx: EffectContext, opponent: unknown, apply: ApplyEffects): string | null {
  if (typeof opponent !== 'string') return 'choose an opponent';
  const rival = ctx.content.rivals.find(opponent);
  if (!rival) return 'there is no such rival to spar';
  const state = draft.rivals[rival.id];
  if (!state || state.expelled) return 'they are not at the sect';
  const enc = ctx.content.encounters.all.find((e) => e.context === 'spar' && e.enemies.some((s) => s.enemy === rival.combatant));
  if (!enc) return 'no spar ring is set for that rival';
  startBattle(draft, ctx, enc.id, apply, 'formal_spar');
  return null;
}
