/**
 * @module core/scrutiny/appraise
 * Paying for inspection (docs/06 §4.3): `request_appraisal` is a free action
 * with an appraiser who stands within talking reach. The fee is Spirit Stones
 * or a favor the appraiser owes (a fee of 0 means that payment is refused).
 *
 * The appraiser rolls their own skill (one d21 on the 'scrutiny' stream)
 * against every flaw in a domain they judge; flaws outside their domains go
 * unseen. The record keeps the TRUE outcome and the verdict the disciple was
 * TOLD. While a rival's bribe holds (`world.bribes`, exactly 3 days) the told
 * verdict is inverted: flawed and suspicious goods are called genuine, and
 * genuine goods suspicious, with no tells or suspicions named.
 */
import { emit, type EffectContext } from '../rules/context.ts';
import { findInstance } from '../run/selectors.ts';
import type {
  AppraisalVerdict,
  HiddenFlawKind,
  ItemInstanceId,
  NpcId,
  RunSaveState,
  ScrutinyOutcome,
} from '../schema/index.ts';
import { TALK_REACH, nearNpc } from '../world/presence.ts';
import { bestOutcome, classify, rollScrutiny } from './check.ts';
import { appraiserLine } from './lines.ts';
import { noteRevealed } from '../samsara/deeds.ts';

const INVERTED: Readonly<Record<AppraisalVerdict, AppraisalVerdict>> = {
  genuine: 'suspicious',
  suspicious: 'genuine',
  flawed: 'genuine',
};

/** Is a rival's bribe holding this appraiser's tongue at `slot`? */
export function isBribed(run: RunSaveState, appraiser: NpcId, slot = run.calendar.slot): boolean {
  return run.world.bribes.some((b) => b.appraiser === appraiser && slot < b.until);
}

export function requestAppraisal(
  draft: RunSaveState,
  ctx: EffectContext,
  appraiser: NpcId,
  item: ItemInstanceId,
  payWith: 'spirit_stones' | 'favor',
): string | null {
  const npc = ctx.content.npcs.find(appraiser);
  const profile = npc?.appraiser;
  if (!npc || !profile) return 'they do not appraise goods';
  const near = nearNpc(draft, ctx.content, appraiser, TALK_REACH);
  if (typeof near === 'string') return near;
  const inst = findInstance(draft, item);
  if (!inst) return 'you do not hold that';
  const key = `appraise:${appraiser}:${inst.id}`;
  if (draft.world.slotKeys.includes(key)) return `${npc.name} has already looked at that today`;

  if (payWith === 'spirit_stones') {
    if (profile.feeSpiritStones <= 0) return `${npc.name} will not take stones`;
    if (draft.inventory.spiritStones < profile.feeSpiritStones) return `${npc.name} asks ${profile.feeSpiritStones} Spirit Stones`;
    draft.inventory.spiritStones -= profile.feeSpiritStones;
    emit(ctx, { type: 'currency', spiritStones: -profile.feeSpiritStones, merit: 0 });
  } else if (payWith === 'favor') {
    if (profile.feeFavor <= 0) return `${npc.name} will not trade on favors`;
    const owed = draft.social.favors[appraiser] ?? 0;
    if (owed < profile.feeFavor) return `${npc.name} owes you no favor`;
    draft.social.favors[appraiser] = owed - profile.feeFavor;
  } else return 'pay with stones or a favor';
  draft.world.slotKeys.push(key);

  const r = rollScrutiny(draft);
  const revealed: HiddenFlawKind[] = [];
  const suspected: HiddenFlawKind[] = [];
  let outcome: ScrutinyOutcome = inst.flaws.length === 0 ? 'revealed' : 'deceived';
  for (const f of inst.flaws) {
    // A flaw outside the appraiser's domains goes unseen.
    const o = profile.domains.includes(f.domain) ? classify(profile.skill + r, f.concealment) : 'deceived';
    outcome = bestOutcome(outcome, o);
    if (o === 'revealed') revealed.push(f.kind);
    else if (o === 'suspicion') suspected.push(f.kind);
  }
  const honest: AppraisalVerdict = revealed.length > 0 ? 'flawed' : suspected.length > 0 ? 'suspicious' : 'genuine';
  const bribed = isBribed(draft, appraiser);
  const told = bribed ? INVERTED[honest] : honest;
  inst.appraisals.push({
    by: appraiser,
    slot: draft.calendar.slot,
    outcome,
    verdict: told,
    revealed: bribed ? [] : revealed,
    suspected: bribed ? [] : suspected,
  });
  if (!bribed) {
    draft.stats.scrutinyReveals += revealed.length;
    noteRevealed(draft, revealed);
  }
  if ((told === 'genuine' && inst.flaws.length > 0) || told !== honest) draft.stats.timesDeceived += 1;
  emit(ctx, { type: 'scrutiny', by: appraiser, subject: inst.id, perceived: told, text: appraiserLine(npc.name, told) });
  return null;
}
