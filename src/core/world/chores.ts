/**
 * @module core/world/chores
 * Sect chores (docs/03 §8.2): reliable merit from `ChoreDef.merit` on 'world',
 * skill xp, a rumour chance and risk effects (10%). A chore with a minigame
 * (Martial Forms) plays it and pays by grade instead. A chore that `uncovers`
 * sabotage methods (`chore.copy_ledgers` → `ledger_forgery`) is a look at
 * every such trace with its bonus: the main way to find forged ledger lines.
 *
 * Rumours are what the sect whispers: half the time, if a rival has left a
 * trace a look could find, a hint at its site; otherwise idle talk.
 */
import { emit, roll, type EffectContext } from '../rules/context.ts';
import { evaluateCondition } from '../rules/conditions.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import { searchTraces, traceVia } from '../rivals/traces.ts';
import { startMinigame, temperingTier } from '../run/minigames.ts';
import { endSlot } from '../run/pipeline.ts';
import { CHORE_RISK_CHANCE } from '../run/yields.ts';
import type { ChoreDef, ChoreId, Effect, RunSaveState } from '../schema/index.ts';
import { findInteractable } from './zones.ts';

/** Injury at which Body Tempering is unavailable (docs/04 §6.6). */
export const TEMPERING_INJURY_LOCK = 2;

const IDLE_TALK = [
  'Idle talk drifts over the work: who will climb the Jade Steps, and who will fall.',
  'Someone swears the Steward counts merit twice when the Hall is empty.',
  'They say the Black Market lanterns burn green when an elder walks past.',
  'Old Bai muttered about the moon again. Nobody listened.',
] as const;

export function temperingLocked(run: RunSaveState): string | null {
  return run.character.afflictions.injury >= TEMPERING_INJURY_LOCK ? 'Body Tempering waits until your injuries mend' : null;
}

/** Roll the chore's rumour on 'world' and emit it. */
function rumor(draft: RunSaveState, ctx: EffectContext, chance: number): void {
  const sites = draft.world.traces.filter((t) => !t.discovered && !t.spent && traceVia(ctx.content, t) === 'look').map((t) => t.site);
  const pick = roll(draft, 'world', (rng) => {
    if (!rng.chance(chance)) return null;
    if (sites.length > 0 && rng.chance(0.5)) return { kind: 'hint' as const, site: rng.pick(sites) };
    return { kind: 'talk' as const, text: rng.pick(IDLE_TALK) };
  });
  if (!pick) return;
  if (pick.kind === 'hint') {
    const where = findInteractable(ctx.content, pick.site)?.obj.name ?? 'the courtyard';
    emit(ctx, { type: 'rumor', text: `Someone was seen lingering by the ${where.toLowerCase()} when no one should have been there.`, about: null });
  } else emit(ctx, { type: 'rumor', text: pick.text, about: null });
}

/** The look a chore that uncovers sabotage makes at its traces. */
function uncover(draft: RunSaveState, ctx: EffectContext, def: ChoreDef): void {
  const u = def.uncovers;
  if (!u) return;
  const traces = draft.world.traces.filter((t) => u.methods.includes(t.method) && t.slot <= draft.calendar.slot);
  const { found, suspected } = searchTraces(draft, ctx, traces, u.bonus);
  const lines = [...found.map((t) => t.check.reveal), ...suspected.map((t) => t.check.suspicion)];
  if (lines.length === 0) return;
  emit(ctx, { type: 'scrutiny', by: 'self', subject: def.id, perceived: found.length > 0 ? 'flawed' : 'suspicious', text: lines.join(' ') });
}

export function doChore(draft: RunSaveState, ctx: EffectContext, choreId: ChoreId): string | null {
  const def = ctx.content.chores.find(choreId);
  if (!def) return 'unknown chore';
  if (def.available && !evaluateCondition(draft, def.available, ctx.content)) return `${def.name} is not available now`;
  if (def.minigame === 'body_tempering') {
    const locked = temperingLocked(draft);
    if (locked) return locked;
    rumor(draft, ctx, def.rumorChance);
    uncover(draft, ctx, def);
    const stage = draft.character.cultivation.temperingStage;
    startMinigame(draft, ctx, 'sect_chore', 'body_tempering', temperingTier(stage), { kind: 'body_tempering', chore: def.id });
    return null;
  }
  const outcome = roll(draft, 'world', (rng) => ({
    merit: rng.range(def.merit),
    mishap: def.risk !== undefined && def.risk.length > 0 && rng.chance(CHORE_RISK_CHANCE),
  }));
  const effects: Effect[] = [{ kind: 'merit', delta: outcome.merit, reason: def.name }];
  if (def.skill) effects.push({ kind: 'skill_xp', skill: def.skill, amount: def.skillXp });
  if (outcome.mishap && def.risk) effects.push(...def.risk);
  if (def.effects) effects.push(...def.effects);
  applyEffectsTo(draft, effects, ctx);
  rumor(draft, ctx, def.rumorChance);
  uncover(draft, ctx, def);
  endSlot(draft, ctx, 'sect_chore');
  return null;
}
