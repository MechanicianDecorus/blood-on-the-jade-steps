/**
 * Narrative graph integrity (docs/06 §3, §6; docs/08 M6 gate).
 *
 *   dialogue  every node of every tree is reachable from its entries through
 *             choices (`next`, and `fail.next` of checked choices); every
 *             link resolves; quest-gated entries name real stages
 *   quests    a fixed-point search over (quest, stage) facts proves every
 *             quest has a reachable success AND a reachable failure, and every
 *             stage is reachable at all. A stage is reached by: an origin's
 *             start; a `quest_stage` effect anywhere in content whose gates
 *             could hold given the facts so far (dialogue entries, showIf and
 *             enableIf, `when` effects, `next[]` conditions); a `next[]` edge
 *             of a reached stage; and, for a started quest with a deadline,
 *             its first failure stage. The evaluation is optimistic about the
 *             world (stats, days, flags can be arranged) and exact about quest
 *             stages: a gate on a stage no content can reach never opens.
 */
import { describe, expect, it } from 'vitest';
import type { Condition, DialogueTree, Effect, QuestDef } from '../../src/core/schema';
import { buildContentDB } from '../../src/data';

const db = buildContentDB();
type Facts = Set<string>;
const fact = (quest: string, stage: string): string => `${quest}#${stage}`;

function questOf(id: string): QuestDef | undefined {
  return db.quests.find(id as never);
}

/** Could `cond` hold once the facts are reached? Exact on quest stages, optimistic on all else. */
function could(cond: Condition | undefined, facts: Facts): boolean {
  if (!cond) return true;
  switch (cond.kind) {
    case 'all':
      return cond.of.every((c) => could(c, facts));
    case 'any':
      return cond.of.some((c) => could(c, facts));
    case 'not':
      return true;
    case 'quest_stage':
      return facts.has(fact(cond.quest, cond.stage));
    case 'quest_status': {
      const q = questOf(cond.quest);
      if (!q || cond.status === 'unstarted') return true;
      return q.stages.some((s) => facts.has(fact(q.id, s.id)) && (s.terminal ?? 'active') === cond.status);
    }
    default:
      return true;
  }
}

/** Every `quest_stage` effect reachable inside a list of effects, given the facts. */
function stageEffects(effects: readonly Effect[] | undefined, facts: Facts, out: [string, string][]): void {
  for (const e of effects ?? []) {
    if (e.kind === 'quest_stage') out.push([e.quest, e.stage]);
    else if (e.kind === 'when') {
      if (could(e.cond, facts)) stageEffects(e.effects, facts, out);
      stageEffects(e.otherwise, facts, out);
    } else if (e.kind === 'chance') stageEffects(e.effects, facts, out);
  }
}

/** Effects outside dialogues and quests: walk the content, never into a condition. */
/** Content fields that hold `Effect[]` (docs/07): encounters, chores, expeditions, items, qiyu, scrutiny. */
const EFFECT_KEYS = ['effects', 'onEnter', 'onReveal', 'onSuspicion', 'rewards', 'defeatEffects', 'failEffects', 'otherwise', 'risk', 'consequences', 'onFail', 'cost'];
const CONDITION_KEYS = new Set(['when', 'showIf', 'enableIf', 'cond', 'of', 'entries', 'override', 'overrides', 'window']);
function looseEffects(value: unknown, facts: Facts, out: [string, string][], key = ''): void {
  if (CONDITION_KEYS.has(key)) return;
  if (Array.isArray(value)) {
    if (value.every((v) => v !== null && typeof v === 'object' && 'kind' in v) && EFFECT_KEYS.includes(key))
      stageEffects(value as Effect[], facts, out);
    for (const v of value) looseEffects(v, facts, out);
  } else if (value !== null && typeof value === 'object')
    for (const [k, v] of Object.entries(value)) looseEffects(v, facts, out, k);
}

const LOOSE = [db.chores.all, db.encounters.all, db.npcs.all, db.zones.all, db.expeditions.all, db.items.all, db.qiyu.all, db.clues.all];

/** Nodes of `tree` reachable given the facts (entries and choices whose gates could hold). */
function reachableNodes(tree: DialogueTree, facts: Facts | null): Set<string> {
  const seen = new Set<string>();
  const queue = tree.entries.filter((e) => facts === null || could(e.when, facts)).map((e) => e.node);
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const c of tree.nodes[id]?.choices ?? []) {
      if (facts !== null && !(could(c.showIf, facts) && could(c.enableIf, facts))) continue;
      if (c.next !== null) queue.push(c.next);
      if (c.check && c.fail?.next) queue.push(c.fail.next);
    }
  }
  return seen;
}

function reachFacts(): Facts {
  const facts: Facts = new Set();
  for (const o of db.origins.all) for (const q of o.exclusiveQuests) facts.add(fact(q, questOf(q)!.stages[0]!.id));
  for (let changed = true; changed; ) {
    const before = facts.size;
    const out: [string, string][] = [];
    for (const tree of db.dialogues.all) {
      for (const id of reachableNodes(tree, facts)) {
        const node = tree.nodes[id]!;
        stageEffects(node.effects, facts, out);
        stageEffects(node.scrutiny?.onReveal, facts, out);
        stageEffects(node.scrutiny?.onSuspicion, facts, out);
        for (const c of node.choices) {
          if (!(could(c.showIf, facts) && could(c.enableIf, facts))) continue;
          stageEffects(c.effects, facts, out);
          if (c.check) stageEffects(c.fail?.effects, facts, out);
        }
      }
    }
    for (const group of LOOSE) looseEffects(group, facts, out);
    for (const q of db.quests.all) {
      const started = q.stages.filter((s) => facts.has(fact(q.id, s.id)));
      for (const s of started) {
        stageEffects(s.onEnter, facts, out);
        for (const n of s.next) if (could(n.when, facts)) out.push([q.id, n.stage]);
      }
      const failure = q.stages.find((s) => s.terminal === 'failure');
      if (q.deadline !== undefined && failure && started.some((s) => !s.terminal)) out.push([q.id, failure.id]);
    }
    for (const [q, s] of out) facts.add(fact(q, s));
    changed = facts.size !== before;
  }
  return facts;
}

describe('dialogue trees', () => {
  it('one tree for each of the nine sect folk and six rivals, each named on its NPC', () => {
    expect(db.dialogues.all).toHaveLength(15);
    for (const npc of db.npcs.all) {
      const tree = db.dialogues.find(npc.dialogue);
      expect(tree, npc.id).toBeDefined();
      expect(tree?.npc).toBe(npc.id);
    }
  });

  it('every node is reachable from its entries, and every link resolves', () => {
    for (const tree of db.dialogues.all) {
      for (const e of tree.entries) expect(tree.nodes[e.node], `${tree.id} entry ${e.node}`).toBeDefined();
      const seen = reachableNodes(tree, null);
      const orphans = Object.keys(tree.nodes).filter((id) => !seen.has(id));
      expect(orphans, tree.id).toEqual([]);
      for (const node of Object.values(tree.nodes)) {
        expect(node.id).toBe(Object.entries(tree.nodes).find(([, n]) => n === node)?.[0]);
        for (const c of node.choices) {
          if (c.next !== null) expect(tree.nodes[c.next], `${tree.id}.${node.id}.${c.id}`).toBeDefined();
          if (c.fail?.next) expect(tree.nodes[c.fail.next], `${tree.id}.${node.id}.${c.id} fail`).toBeDefined();
          if (c.check) expect(c.fail, `${tree.id}.${node.id}.${c.id}: a check needs an authored failure`).toBeDefined();
        }
        expect(new Set(node.choices.map((c) => c.id)).size, `${tree.id}.${node.id}`).toBe(node.choices.length);
      }
    }
  });

  it('the last entry of every tree always opens (a greeting for every mood)', () => {
    for (const tree of db.dialogues.all) expect(tree.entries.at(-1)?.when, tree.id).toEqual({ kind: 'all', of: [] });
  });
});

describe('quests', () => {
  const facts = reachFacts();

  it('ten quests: six rival arcs and four origin quests, every stage id unique and every edge resolving', () => {
    expect(db.quests.all.map((q) => q.id).sort()).toEqual(
      [
        'quest.ledger_of_lies',
        'quest.spiked_blade',
        'quest.bitter_harvest',
        'quest.false_canon',
        'quest.moonlit_pact',
        'quest.ninth_rat',
        'quest.masters_last_recipe',
        'quest.the_thrown_duel',
        'quest.whose_scroll',
        'quest.blood_of_the_branch',
      ].sort(),
    );
    for (const q of db.quests.all) {
      const ids = q.stages.map((s) => s.id);
      expect(new Set(ids).size, q.id).toBe(ids.length);
      for (const s of q.stages) for (const n of s.next) expect(ids, `${q.id}.${s.id} → ${n.stage}`).toContain(n.stage);
      for (const s of q.stages.filter((x) => x.terminal)) expect(s.next, `${q.id}.${s.id} is terminal`).toEqual([]);
    }
  });

  it('every quest has a reachable success AND a reachable failure', () => {
    for (const q of db.quests.all) {
      const reached = (t: string) => q.stages.some((s) => s.terminal === t && facts.has(fact(q.id, s.id)));
      expect(reached('success'), `${q.id} success`).toBe(true);
      expect(reached('failure'), `${q.id} failure`).toBe(true);
    }
  });

  it('every stage of every quest is reachable', () => {
    const unreached = db.quests.all.flatMap((q) => q.stages.filter((s) => !facts.has(fact(q.id, s.id))).map((s) => `${q.id}#${s.id}`));
    expect(unreached).toEqual([]);
  });

  it('every quest-stage reference in content names a real stage', () => {
    const refs: [string, string][] = [];
    const walk = (v: unknown): void => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v !== null && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        if (o.kind === 'quest_stage' && typeof o.quest === 'string' && typeof o.stage === 'string') refs.push([o.quest, o.stage]);
        Object.values(o).forEach(walk);
      }
    };
    walk([db.dialogues.all, db.quests.all, ...LOOSE]);
    for (const [q, s] of refs) expect(questOf(q)?.stages.some((x) => x.id === s), `${q}#${s}`).toBe(true);
  });
});
