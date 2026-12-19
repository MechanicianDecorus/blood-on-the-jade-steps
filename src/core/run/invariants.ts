/**
 * @module core/run/invariants
 * Structural and economic invariants of a RunSaveState (docs/01 §7.1–§7.2,
 * docs/08 M1 gate). The bot simulations check them after every command; any
 * problem is a core bug, raised as an InvariantError by `assertRunInvariants`.
 *
 * Covers: schema version and RNG streams; calendar bounds and the fixed clear
 * Days 1/30; cultivation (layer range, progress window, bottleneck iff clamped);
 * attribute, skill, affliction, vitals and social ranges; inventory ids, stack
 * quantities and loadout references; the merit ledger balancing to the totals;
 * pending activity and run-end consistency; (M6) an open dialogue names a real
 * node, Day 30 is the Assessment (phase by slot, bracket winners, the duel).
 */
import { InvariantError } from '../assert.ts';
import { deriveCharacterStats } from '../character/derive.ts';
import {
  ASSESSMENT_FIRST_SLOT,
  ATTRIBUTE_MAX,
  CAMPAIGN_DAYS,
  HEART_DEMON_MAX,
  RUN_SCHEMA_VERSION,
  SKILL_MAX,
  TOTAL_SLOTS,
} from '../constants.ts';
import { isValidRngState } from '../rng/prng.ts';
import type { ContentDB, RunSaveState } from '../schema/index.ts';
import { ASSESSMENT_PHASES, RNG_STREAMS } from '../schema/index.ts';
import { equippedIds, instanceSeq, maxLayer, netMerit } from './selectors.ts';

const SOCIAL_RANGE = 100;

const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);
const within = (n: unknown, lo: number, hi: number): boolean => isInt(n) && n >= lo && n <= hi;

export function runInvariantProblems(run: RunSaveState, content: ContentDB): string[] {
  const out: string[] = [];
  const p = (msg: string): void => void out.push(msg);

  if (run.schemaVersion !== RUN_SCHEMA_VERSION) p(`schemaVersion ${run.schemaVersion} ≠ ${RUN_SCHEMA_VERSION}`);
  for (const s of RNG_STREAMS) if (!isValidRngState(run.rng[s])) p(`rng.${s} is not a valid state`);

  // Calendar.
  const { slot, weather } = run.calendar;
  if (!within(slot, 0, TOTAL_SLOTS - 1)) p(`calendar.slot ${slot} out of range`);
  if (slot < ASSESSMENT_FIRST_SLOT && run.assessment) p(`the Assessment began early, at slot ${slot}`);
  if (slot >= ASSESSMENT_FIRST_SLOT && !run.ended && !run.assessment) p('Day 30 dawned without the Assessment');
  const day30 = run.assessment;
  if (day30) {
    const phaseSlot = ASSESSMENT_FIRST_SLOT + ASSESSMENT_PHASES.indexOf(day30.phase);
    if (slot !== phaseSlot) p(`Assessment phase ${day30.phase} at slot ${slot}`);
    for (const m of day30.bracket) if (m.winner !== null && m.winner !== m.a && m.winner !== m.b) p(`bracket winner ${m.winner} not in its match`);
    if (day30.duel !== null && !run.battle && !run.ended) p('an Assessment duel without a battle');
    if (day30.result && !run.ended) p('the verdict was read but the run did not end');
  }
  const d = run.dialogue;
  if (d && !content.dialogues.find(d.tree)?.nodes[d.node]) p(`dialogue at unknown node ${d.tree}.${d.node}`);
  if (d && run.ended) p('an ended run still has a dialogue open');
  if (weather.length !== CAMPAIGN_DAYS) p(`weather has ${weather.length} days`);
  if (weather[0] !== 'clear' || weather[CAMPAIGN_DAYS - 1] !== 'clear') p('Days 1 and 30 must be clear');

  // Cultivation.
  const ch = run.character;
  const c = ch.cultivation;
  const top = maxLayer(content);
  const layer = content.realmLayers[c.layer - 1];
  if (!within(c.layer, 1, top) || !layer) p(`layer ${c.layer} out of range`);
  else {
    if (!within(c.progress, 0, layer.progressToNext)) p(`progress ${c.progress} outside 0..${layer.progressToNext}`);
    if (c.atBottleneck !== (c.progress === layer.progressToNext)) p('atBottleneck must hold exactly when progress is clamped');
    if (c.atBottleneck && !layer.bottleneck && c.layer < top) p(`layer ${c.layer} is not a bottleneck`);
  }

  // Character ranges.
  for (const [k, v] of Object.entries(ch.attributes)) if (!within(v, 1, ATTRIBUTE_MAX)) p(`attribute ${k} = ${v}`);
  for (const [k, v] of Object.entries(ch.skills)) if (!within(v, 0, SKILL_MAX)) p(`skill ${k} = ${v}`);
  const a = ch.afflictions;
  const setbackMax = (id: string): number => content.setbacks.find(id as never)?.max ?? Number.POSITIVE_INFINITY;
  if (!within(a.toxicity, 0, setbackMax('pill_toxicity'))) p(`toxicity ${a.toxicity}`);
  if (!within(a.qiDeviation, 0, setbackMax('qi_deviation'))) p(`qiDeviation ${a.qiDeviation}`);
  if (!within(a.heartDemon, 0, HEART_DEMON_MAX)) p(`heartDemon ${a.heartDemon}`);
  if (!within(a.foundationPurity, 0, 100)) p(`foundationPurity ${a.foundationPurity}`);
  const injuryFatal = content.setbacks.find('injury')?.fatalAt ?? null;
  if (!within(a.injury, 0, setbackMax('injury'))) p(`injury ${a.injury}`);
  if (!run.ended && injuryFatal !== null && a.injury >= injuryFatal) p(`injury ${a.injury} is fatal but the run goes on`);
  if (layer) {
    // Derivation needs a real layer; a broken layer is already reported above.
    const derived = deriveCharacterStats(run, content);
    const hpFloor = run.battle === null && !run.ended ? 1 : 0;
    if (!within(ch.hp, hpFloor, derived.max_hp)) p(`hp ${ch.hp} outside ${hpFloor}..${derived.max_hp}`);
    if (!within(ch.qi, 0, derived.max_qi)) p(`qi ${ch.qi} outside 0..${derived.max_qi}`);
  }
  const learned = new Set(ch.techniques.map((t) => t.technique));
  if (learned.size !== ch.techniques.length) p('a technique is learned twice');
  for (const [stance, l] of Object.entries(ch.loadout.stances))
    for (const t of [...l.techniques, l.counterArt, l.passive]) if (t !== null && !learned.has(t)) p(`${stance} slots unlearned ${t}`);

  // Inventory.
  const inv = run.inventory;
  if (!within(inv.spiritStones, 0, Number.MAX_SAFE_INTEGER)) p(`spiritStones ${inv.spiritStones}`);
  const ids = new Set<string>();
  for (const i of inv.items) {
    if (ids.has(i.id)) p(`duplicate instance ${i.id}`);
    ids.add(i.id);
    const seq = instanceSeq(i.id);
    if (!(seq >= 1 && seq < inv.nextSeq)) p(`${i.id} is outside 1..${inv.nextSeq - 1}`);
    if (!within(i.qty, 1, Number.MAX_SAFE_INTEGER)) p(`${i.id} has qty ${i.qty}`);
    const def = content.items.find(i.def);
    if (!def) p(`${i.id} has unknown def ${i.def}`);
    else if (!def.stackable && i.qty !== 1) p(`${i.id}: ${i.def} does not stack`);
  }
  const equipped = equippedIds(ch.loadout);
  if (new Set(equipped).size !== equipped.length) p('an instance is equipped twice');
  for (const id of equipped) if (!ids.has(id)) p(`equipped ${id} is not in the inventory`);

  // Merit.
  const m = run.merit;
  if (!isInt(m.earned) || !isInt(m.spent) || !isInt(m.falsified) || m.spent < 0 || m.falsified < 0) p('merit totals must be integers ≥ 0');
  if (m.falsified > m.earned) p('falsified merit exceeds earned merit');
  if (netMerit(m) < 0) p(`net merit ${netMerit(m)} is negative`);
  const ledger = m.ledger.reduce((sum, e) => sum + e.delta, 0);
  if (ledger !== m.earned - m.spent) p(`merit ledger sums to ${ledger}, totals say ${m.earned - m.spent}`);
  const forged = m.ledger.filter((e) => e.falsified).reduce((sum, e) => sum + e.delta, 0);
  if (forged !== m.falsified) p(`forged ledger lines sum to ${forged}, falsified is ${m.falsified}`);

  // Social.
  for (const [k, v] of Object.entries(run.social.standing)) if (!within(v, -SOCIAL_RANGE, SOCIAL_RANGE)) p(`standing ${k} = ${v}`);
  for (const [k, v] of Object.entries(run.social.attitude)) if (!within(v, -SOCIAL_RANGE, SOCIAL_RANGE)) p(`attitude ${k} = ${v}`);

  // Pending activity and run end.
  const pend = run.pending;
  // A battle on the last node holds the cursor one past the end until it settles.
  if (pend?.kind === 'expedition') {
    const last = run.battle ? pend.nodes.length : pend.nodes.length - 1;
    if (!(pend.cursor >= 0 && pend.cursor <= last)) p('expedition cursor out of range');
  }
  if (run.ended && run.battle !== null) p('an ended run still has a battle');
  if (run.ended && pend !== null) p('an ended run still has a pending activity');
  if (run.ended && run.ended.slot !== slot) p(`ended.slot ${run.ended.slot} ≠ calendar.slot ${slot}`);
  const consumed = Object.values(run.stats.slotsByActivity).reduce((s, n) => s + n, 0);
  if (consumed > slot) p(`${consumed} slots recorded by activity, but only ${slot} have passed`);
  return out;
}

/** Throw an InvariantError naming every broken invariant. */
export function assertRunInvariants(run: RunSaveState, content: ContentDB): void {
  const problems = runInvariantProblems(run, content);
  if (problems.length > 0) throw new InvariantError(`run ${run.runId} @ slot ${run.calendar.slot}: ${problems.join('; ')}`);
}
