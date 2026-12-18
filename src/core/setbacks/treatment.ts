/**
 * @module core/setbacks/treatment
 * The `treatment` activity (docs/03 §3.2, docs/04 §6): a physician treats one
 * setback. The first of that physician's SetbackDef `treatment` cures the
 * disciple can pay is used; its `cost` Effects are paid, then the cure applies,
 * and the slot ends. Costs: spirit stones in hand, favors the physician owes
 * (social.favors > 0, docs/03 §5), and net merit.
 */
import { afflictionValue } from '../character/afflictions.ts';
import { type EffectContext } from '../rules/context.ts';
import { applyEffectsTo } from '../rules/effects.ts';
import type { CureOption, Effect, NpcId, RunSaveState, SetbackKind } from '../schema/index.ts';
import { endSlot } from '../run/pipeline.ts';
import { netMerit } from '../run/selectors.ts';

type TreatmentCure = Extract<CureOption, { kind: 'treatment' }>;

/** Whether the disciple can pay every cost Effect (only debits are checked). */
export function canPay(run: RunSaveState, cost: readonly Effect[]): boolean {
  let stones = 0;
  let merit = 0;
  const favors = new Map<NpcId, number>();
  for (const e of cost) {
    if (e.kind === 'spirit_stones' && e.delta < 0) stones += -e.delta;
    else if (e.kind === 'merit' && e.delta < 0) merit += -e.delta;
    else if (e.kind === 'favor' && e.delta < 0) favors.set(e.npc, (favors.get(e.npc) ?? 0) - e.delta);
  }
  if (run.inventory.spiritStones < stones || netMerit(run.merit) < merit) return false;
  for (const [npc, n] of favors) if ((run.social.favors[npc] ?? 0) < n) return false;
  return true;
}

/** The physician's treatments for this setback, in data order. */
export function treatmentsFor(ctx: EffectContext, physician: NpcId, setback: SetbackKind): TreatmentCure[] {
  const def = ctx.content.setbacks.find(setback);
  return (def?.cures ?? []).filter((c): c is TreatmentCure => c.kind === 'treatment' && c.npc === physician);
}

export function commitTreatment(draft: RunSaveState, ctx: EffectContext, physician: NpcId, setback: SetbackKind): string | null {
  const def = ctx.content.setbacks.find(setback);
  if (!def) return 'unknown setback';
  // The physician is known by the cure table; NpcDefs (and their schedules) arrive with M5.
  const name = ctx.content.npcs.find(physician)?.name ?? 'the physician';
  const options = treatmentsFor(ctx, physician, setback);
  if (options.length === 0) return `${name} cannot treat ${def.name}`;
  if (afflictionValue(draft.character, setback) <= 0) return `there is no ${def.name.toLowerCase()} to treat`;
  const cure = options.find((c) => canPay(draft, c.cost));
  if (!cure) return `you cannot pay for ${name}'s treatment`;
  applyEffectsTo(draft, [...cure.cost, { kind: 'cure', setback, amount: cure.amount }], ctx);
  endSlot(draft, ctx, 'treatment');
  return null;
}
