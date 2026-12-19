/**
 * Perception Firewall property (docs/01 §4.1, docs/06 §4, docs/08 M5 gate).
 * On 1,000 seeds a disciple explores the living sect (tests/helpers/explorer.ts):
 * buying, selling, looks, appraisals, eavesdrops, accusations, stakeouts.
 * After every command, the perceived run and the events must show only
 * what the disciple was told:
 *
 *   - no hidden-truth key anywhere (flaws, outcomes, falsified merit, traces, bribes…)
 *   - an item's verdict is the TOLD verdict of its last appraisal; it names
 *     only tells of revealed flaws, and no unrevealed tell appears in it
 *   - traces show up only when found or sensed; a sensed trace names neither
 *     its actor nor its method, and an undiscovered trace's reveal line is never shown
 *   - rivals show their apparent merit (falsified credits included) and nothing else hidden
 *   - a `scrutiny` event about an item carries the verdict recorded as told
 *   - (M6) a conversation's whisper is the verdict its look recorded, with that
 *     verdict's line; an unrevealed node's reveal line never shows; only
 *     visible choices are listed
 */
import { describe, expect, it } from 'vitest';
import { choiceVisible } from '../../../src/core/narrative/dialogue';
import { isBribed } from '../../../src/core/scrutiny/appraise';
import { perceiveRun, type PerceivedRun } from '../../../src/core/scrutiny/perceive';
import type { DomainEvent, ItemInstance, PerceivedItem, RunSaveState } from '../../../src/core/schema';
import { explore, type Step } from '../../helpers/explorer';
import { content, newRun } from '../../helpers/run';

const SEEDS = Number(process.env.FIREWALL_SEEDS ?? 1000);
const SLOTS = 24;

/** Keys that hold hidden truth and must never appear in a perceived view or an event. */
const HIDDEN_KEYS = new Set([
  'flaws', 'falsified', 'falsifiedMerit', 'corrupted', 'outcome', 'rng', 'traces', 'lastAction', 'concealment',
  'consequences', 'sabotage', 'bribes', 'paranoia', 'sabotages', 'exposures', 'honest', 'truth',
]);
const RIVAL_KEYS = ['id', 'name', 'layer', 'merit', 'exposed', 'expelled', 'pact'];
const VIEW = { genuine: 'appears_genuine', suspicious: 'suspicious', flawed: 'flawed' } as const;

function hiddenKeys(value: unknown, path = '', out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v, i) => hiddenKeys(v, `${path}[${i}]`, out));
  else if (value !== null && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) {
      if (HIDDEN_KEYS.has(k)) out.push(`${path}.${k}`);
      hiddenKeys(v, `${path}.${k}`, out);
    }
  return out;
}

/** What the perceived item may say, given the instance's hidden truth. */
function itemLeaks(inst: ItemInstance, p: PerceivedItem): string[] {
  const out: string[] = [];
  const last = inst.appraisals.at(-1);
  const expected = last ? VIEW[last.verdict] : 'unexamined';
  if (p.verdict !== expected) out.push(`${inst.id}: verdict ${p.verdict}, told ${expected}`);
  const revealed = new Set(inst.appraisals.flatMap((a) => a.revealed));
  const allowed = new Set(inst.flaws.filter((f) => revealed.has(f.kind)).map((f) => f.tell));
  for (const tell of p.knownTells) if (!allowed.has(tell)) out.push(`${inst.id}: unrevealed tell "${tell}"`);
  const json = JSON.stringify(p);
  for (const f of inst.flaws) if (!allowed.has(f.tell) && json.includes(f.tell)) out.push(`${inst.id}: ${f.kind} tell in view`);
  return out;
}

function runLeaks(run: RunSaveState, view: PerceivedRun): string[] {
  const out = hiddenKeys(view).map((k) => `hidden key ${k}`);
  const items = new Map(view.inventory.items.map((i) => [i.id, i]));
  for (const inst of run.inventory.items) {
    const p = items.get(inst.id);
    if (!p) out.push(`${inst.id}: missing from the view`);
    else out.push(...itemLeaks(inst, p));
  }
  for (const m of view.world.markets) {
    const stock = run.world.merchants[m.npc]?.stock ?? [];
    if (m.wares.length !== stock.length) out.push(`${m.npc}: ${m.wares.length} wares shown, ${stock.length} held`);
    m.wares.forEach((w, i) => out.push(...itemLeaks(stock[i]!, w.item)));
  }
  const shown = run.world.traces.filter((t) => t.discovered || t.suspected);
  if (view.world.evidence.length !== shown.length) out.push(`${view.world.evidence.length} traces shown, ${shown.length} known`);
  for (const e of view.world.evidence) {
    const t = run.world.traces.find((x) => x.id === e.id)!;
    if (!t.discovered && (e.actor !== null || e.method !== null || e.text !== t.check.suspicion)) out.push(`${t.id}: a sensed trace names more than unease`);
  }
  const json = JSON.stringify(view);
  const openReveals = new Set(run.world.traces.filter((t) => t.discovered).map((t) => t.check.reveal));
  for (const t of run.world.traces) {
    if (!t.discovered && !openReveals.has(t.check.reveal) && json.includes(t.check.reveal)) out.push(`${t.id}: undiscovered reveal line shown`);
  }
  out.push(...dialogueLeaks(run, view, json));
  for (const r of view.rivals) {
    const truth = run.rivals[r.id]!;
    if (Object.keys(r).sort().join() !== [...RIVAL_KEYS].sort().join()) out.push(`${r.id}: rival keys ${Object.keys(r).join()}`);
    if (r.merit !== truth.merit + truth.falsifiedMerit) out.push(`${r.id}: merit ${r.merit} is not the board's`);
  }
  return out;
}

function dialogueLeaks(run: RunSaveState, view: PerceivedRun, json: string): string[] {
  const d = view.dialogue;
  if (!d || !run.dialogue) return d || run.dialogue ? ['dialogue shown and held disagree'] : [];
  const out: string[] = [];
  const node = content.dialogues.get(run.dialogue.tree).nodes[run.dialogue.node]!;
  const visible = node.choices.filter((c) => choiceVisible(run, { content }, c)).map((c) => c.id);
  if (d.choices.map((c) => c.id).join() !== visible.join()) out.push(`${d.tree}.${d.node}: choices ${d.choices.map((c) => c.id).join()}`);
  const sc = node.scrutiny;
  if (!sc) return out;
  if (d.whisper) {
    const told = run.world.looked[`dlg:${d.tree}:${d.node}`]?.verdict;
    if (told !== d.whisper.perceived) out.push(`${d.tree}.${d.node}: whisper ${d.whisper.perceived}, look told ${told}`);
    const line = { flawed: sc.reveal, suspicious: sc.suspicion, genuine: sc.deceived }[d.whisper.perceived];
    if (d.whisper.text !== line) out.push(`${d.tree}.${d.node}: whisper line is not the told verdict's`);
  }
  if (d.whisper?.perceived !== 'flawed' && json.includes(sc.reveal)) out.push(`${d.tree}.${d.node}: unrevealed reveal line shown`);
  return out;
}

function eventLeaks(step: Step): string[] {
  const out = step.events.flatMap((e) => hiddenKeys(e).map((k) => `${e.type} event: hidden key ${k}`));
  const all = [...step.run.inventory.items, ...Object.values(step.run.world.merchants).flatMap((m) => m.stock)];
  for (const e of step.events) {
    if (e.type !== 'scrutiny') continue;
    const inst = all.find((i) => i.id === e.subject);
    const told = inst?.appraisals.at(-1)?.verdict;
    if (inst && told && e.perceived !== told) out.push(`${inst.id}: event says ${e.perceived}, record told ${told}`);
  }
  return out;
}

interface Tally {
  commands: number;
  denied: number;
  bought: number;
  flawedBought: number;
  appraised: number;
  bribedAppraisals: number;
  reveals: number;
  sensed: number;
  found: number;
  eavesdrops: number;
  accusations: number;
  answers: number;
  whispers: number;
}

function tally(t: Tally, step: Step): void {
  t.commands++;
  if (step.denied) return void t.denied++;
  const has = (type: DomainEvent['type']) => step.events.some((e) => e.type === type);
  if (step.action === 'buy' && has('traded')) {
    t.bought++;
    const newest = step.run.inventory.items.at(-1);
    if (newest && newest.flaws.length > 0) t.flawedBought++;
  }
  if (step.action === 'appraise') {
    t.appraised++;
    if (step.cmd.type === 'request_appraisal' && isBribed(step.before, step.cmd.appraiser)) t.bribedAppraisals++;
  }
  if (has('eavesdropped')) t.eavesdrops++;
  if (has('accused')) t.accusations++;
  if (step.action === 'answer' && step.cmd.type === 'choose') t.answers++;
  if (step.run.dialogue?.whisper && step.events.some((e) => e.type === 'scrutiny')) t.whispers++;
  t.found += step.events.filter((e) => e.type === 'trace_found').length;
  const before = step.before.world.traces.filter((x) => x.suspected && !x.discovered).length;
  const after = step.run.world.traces.filter((x) => x.suspected && !x.discovered).length;
  if (after > before) t.sensed += after - before;
  const rv = (r: RunSaveState) => r.inventory.items.reduce((n, i) => n + i.appraisals.reduce((m, a) => m + a.revealed.length, 0), 0);
  if (rv(step.run) > rv(step.before)) t.reveals++;
}

describe('Perception Firewall: 1,000 seeds of a disciple exploring the sect', () => {
  it('no view or event ever shows hidden truth', { timeout: 180_000 }, () => {
    const t: Tally = { commands: 0, denied: 0, bought: 0, flawedBought: 0, appraised: 0, bribedAppraisals: 0, reveals: 0, sensed: 0, found: 0, eavesdrops: 0, accusations: 0, answers: 0, whispers: 0 };
    const leaks: string[] = [];
    for (let i = 0; i < SEEDS; i++) {
      const seed = `firewall-${String(i).padStart(4, '0')}`;
      explore(newRun({ seed }), SLOTS, (step) => {
        tally(t, step);
        // A denied command leaves the run as it was (already checked); its events still count.
        const found = [...(step.denied ? [] : runLeaks(step.run, perceiveRun(step.run, content))), ...eventLeaks(step)];
        if (found.length > 0 && leaks.length < 20) leaks.push(`${seed} slot ${step.run.calendar.slot} ${step.action}: ${found.join('; ')}`);
      });
    }
    expect(leaks).toEqual([]);
    // The property is only as strong as the play behind it: every channel must have been exercised.
    console.info(`[firewall] ${JSON.stringify(t)}`);
    expect(t.bought).toBeGreaterThan(2000);
    expect(t.flawedBought).toBeGreaterThan(150);
    expect(t.appraised).toBeGreaterThan(3000);
    expect(t.bribedAppraisals).toBeGreaterThan(50);
    expect(t.reveals).toBeGreaterThan(150);
    expect(t.sensed + t.found).toBeGreaterThan(300);
    expect(t.eavesdrops).toBeGreaterThan(3000);
    expect(t.accusations).toBeGreaterThan(300);
    expect(t.answers).toBeGreaterThan(2000);
    expect(t.whispers).toBeGreaterThan(100);
  });
});
