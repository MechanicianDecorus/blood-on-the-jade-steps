/**
 * validateContent (docs/07 §14, docs/08 M1): the M1 ContentDB is clean against
 * the pending ledger, and every class of breakage is reported, never thrown.
 */
import { describe, expect, it } from 'vitest';
import { createRegistry } from '../../../src/core/content/registry';
import { collectIds, validateContent } from '../../../src/core/content/validate';
import type { ContentDB } from '../../../src/core/schema';
import { buildContentDB } from '../../../src/data';
import { PENDING_REFERENCES } from '../../data/pending';

const db = buildContentDB();

/** A copy of `db` with one registry's entries replaced. */
function withEntries<K extends keyof ContentDB>(key: K, edit: (all: unknown[]) => unknown[]): ContentDB {
  const reg = db[key] as unknown as { all: readonly { id: string }[] };
  return { ...db, [key]: createRegistry(key, edit([...reg.all]) as { id: string }[]) } as ContentDB;
}

function problems(content: ContentDB): string[] {
  return validateContent(content, { pending: PENDING_REFERENCES });
}

describe('validateContent: the M1 ContentDB', () => {
  it('has no problems against the pending ledger', () => {
    expect(problems(db)).toEqual([]);
  });

  it('every ledger entry is still referenced (no dead ledger lines)', () => {
    const referenced = collectIds(Object.values(db).map((v) => (v as { all?: unknown }).all ?? v));
    expect([...PENDING_REFERENCES].filter((id) => !referenced.has(id))).toEqual([]);
  });

  it('without the ledger, exactly the ledger ids dangle', () => {
    const dangling = new Set(validateContent(db).map((p) => p.match(/dangling reference (\S+)/)?.[1]));
    expect([...dangling].sort()).toEqual([...PENDING_REFERENCES].sort());
  });

  it('a stale ledger entry is a problem', () => {
    const stale = new Set([...PENDING_REFERENCES, 'item.wpn_rusted_dagger']);
    expect(validateContent(db, { pending: stale })).toEqual([
      'pending ledger: item.wpn_rusted_dagger is defined now; remove it',
    ]);
  });
});

describe('validateContent: reports each class of breakage', () => {
  const first = <T>(all: unknown[]): T => all[0] as T;

  it.each<[string, () => ContentDB, string]>([
    [
      'dangling reference',
      () => withEntries('origins', (all) => [{ ...first<object>(all), startingItems: [{ item: 'item.ghost', qty: 1 }] }, ...all.slice(1)]),
      'origins: dangling reference item.ghost',
    ],
    [
      'wrong namespace',
      () => withEntries('chores', (all) => [{ ...first<object>(all), id: 'task.copy' }]),
      'chores: id task.copy is not in namespace chore.*',
    ],
    [
      'technique ↔ manual disagreement',
      () =>
        withEntries('techniques', (all) =>
          all.map((t) => ((t as { id: string }).id === 'tech.rising_cut' ? { ...(t as object), manual: 'manual.nameless_fragment' } : t)),
        ),
      'manuals: manual.outer_sect_sword unlocks tech.rising_cut, whose manual is manual.nameless_fragment',
    ],
    [
      'zero quantity',
      () => withEntries('origins', (all) => [{ ...first<object>(all), startingItems: [{ item: 'item.wpn_rusted_dagger', qty: 0 }] }]),
      'gives 0 × item.wpn_rusted_dagger',
    ],
    [
      'reversed chore range',
      () => withEntries('chores', (all) => [{ ...first<object>(all), merit: [30, 20] }]),
      'chores: chore.copy_ledgers merit range is reversed',
    ],
    [
      'empty expedition table',
      () => withEntries('expeditions', (all) => [{ ...first<object>(all), table: [] }]),
      'expeditions: exp.misty_foothills has an empty node table',
    ],
    [
      'setback stages out of order',
      () =>
        withEntries('setbacks', (all) =>
          all.map((s) => {
            const def = s as { id: string; stages: { atLeast: number }[] };
            return def.id === 'pill_toxicity' ? { ...def, stages: [...def.stages].reverse() } : def;
          }),
        ),
      'setbacks: pill_toxicity stage',
    ],
    [
      'unordered grade thresholds',
      () =>
        withEntries('minigames', (all) =>
          all.map((m) => {
            const def = m as { id: string; grades: object };
            return def.id === 'qi_gathering' ? { ...def, grades: { C: 0.9, B: 0.7, A: 0.85, S: 0.95 } } : def;
          }),
        ),
      'minigames: qi_gathering grade thresholds must ascend',
    ],
    [
      'unwalkable spawn',
      () => withEntries('zones', (all) => [{ ...first<object>(all), spawn: { x: 0, y: 0 } }, ...all.slice(1)]),
      'spawn 0,0 is not walkable',
    ],
    [
      'quest stage that does not exist',
      () => withEntries('chores', (all) => [{ ...first<object>(all), risk: [{ kind: 'quest_stage', quest: 'quest.ledger_of_lies', stage: 'nowhere' }] }]),
      'chores: quest.ledger_of_lies has no stage nowhere',
    ],
    [
      'assessment layer beyond the realm',
      () => ({ ...db, assessment: { ...db.assessment, minLayer: 12 } }),
      'assessment: minLayer 12 is not a realm layer',
    ],
    [
      'gap in the realm layers',
      () => ({ ...db, realmLayers: db.realmLayers.filter((l) => l.layer !== 5) }),
      'realmLayers: entry 4 is layer 6, expected 5',
    ],
  ])('%s', (_label, broken, message) => {
    const found = problems(broken());
    expect(found.some((p) => p.includes(message)), found.join('\n')).toBe(true);
  });

  it('dialogue graphs must be closed', () => {
    const tree = db.dialogues.all[0]!;
    const [key, node] = Object.entries(tree.nodes)[0]!;
    const broken = withEntries('dialogues', (all) => [
      { ...tree, nodes: { ...tree.nodes, [key]: { ...node, choices: [{ id: 'c.x', text: 'x', effects: [], next: 'n.ghost' }] } } },
      ...all.slice(1),
    ]);
    expect(problems(broken)).toContain(`dialogues: ${tree.id}/${key}/c.x → missing node n.ghost`);
  });

  it('never throws on odd values', () => {
    expect(() => collectIds({ a: [null, undefined, 3, { 'item.key': 'x' }], b: 'zone.bamboo_dormitories' })).not.toThrow();
    expect([...collectIds({ 'item.key': 'npc.su', b: ['not an id', 'Zone.X'] })]).toEqual(['item.key', 'npc.su']);
  });
});
