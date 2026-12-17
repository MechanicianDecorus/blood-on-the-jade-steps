/**
 * Integrity of src/data/samples.ts (mirrored in docs/07 §14).
 *
 * Every namespaced id the samples mention must either be defined in the
 * samples / M0 registries, or appear in PENDING_REFERENCES — the explicit
 * ledger of content later milestones must author. Burn this list down;
 * never grow it silently.
 */
import { describe, expect, it } from 'vitest';
import { ASSESSMENT_MIN_LAYER, INNER_SECT_SEATS } from '../../src/core';
import { counterMatrix, roots } from '../../src/data';
import * as S from '../../src/data/samples';

const PENDING_REFERENCES = new Set<string>([
  // items
  'item.wpn_rusted_dagger',
  'item.manual_nameless_fragment',
  'item.herb_jade_lotus',
  'item.pill_heart_protecting',
  'item.key_second_ledger',
  // techniques & manuals
  'tech.talisman_fireburst',
  'tech.reflected_moon_counter',
  'manual.nameless_fragment',
  'manual.drowned_moon_canon',
  // npcs
  'npc.pill_master_ouyang',
  'npc.ren_jiu',
  'npc.physician_su',
  'npc.elder_wen',
  'npc.lan_qiuye',
  // quests
  'quest.masters_last_recipe',
  'quest.whose_scroll',
  'quest.spiked_blade',
  // creation & samsara
  'origin.thunderstruck_woodcutter',
  'origin.pill_poisoned_orphan',
  'trait.ledger_eye',
  'fate.ledger_buyer',
  'fate.ruthless',
  'echo.drowned_moon_glimpse',
  'echo.moon_inheritor',
  'echo.ledger_sight',
  // world
  'zone.outer_courtyard',
  'zone.contribution_hall',
  'zone.black_market',
  'zone.mountain_gate',
  'obj.moon_drinking_pool',
]);

/** Namespaces validated elsewhere: free-form flags; engine-owned sprites/arenas. */
const EXEMPT_NAMESPACES = new Set(['flag', 'sprite', 'arena']);
const ID_PATTERN =
  /^(origin|root|trait|fate|echo|know|item|recipe|manual|tech|intent|enemy|enc|arena|npc|zone|obj|dlg|quest|clue|qiyu|flag|exp|chore|sprite)\.[a-z0-9_]+$/;

function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) collectStrings(v, out);
  return out;
}

const allSamples = Object.values(S);
const defined = new Set<string>(roots.all.map((r) => r.id));
for (const group of allSamples) {
  if (!Array.isArray(group)) continue;
  for (const entry of group as unknown[]) {
    const id = (entry as { id?: unknown }).id;
    if (typeof id === 'string') defined.add(id);
  }
}
for (const zone of S.SAMPLE_ZONES) for (const obj of zone.interactables) defined.add(obj.id);

describe('sample content: reference integrity', () => {
  it('every referenced id is defined or explicitly pending', () => {
    const referenced = new Set(collectStrings(allSamples).filter((s) => ID_PATTERN.test(s)));
    const dangling = [...referenced].filter(
      (id) => !defined.has(id) && !PENDING_REFERENCES.has(id) && !EXEMPT_NAMESPACES.has(id.split('.')[0]!),
    );
    expect(dangling).toEqual([]);
  });

  it('the pending ledger has no stale entries (defined ids must leave it)', () => {
    expect([...PENDING_REFERENCES].filter((id) => defined.has(id))).toEqual([]);
  });

  it('sample ids are unique across all groups', () => {
    const ids: string[] = [];
    for (const group of allSamples) {
      if (!Array.isArray(group)) continue;
      for (const entry of group as { id?: unknown }[]) if (typeof entry.id === 'string') ids.push(entry.id);
    }
    expect(ids.length).toBe(new Set(ids).size);
  });
});

describe('sample content: structural rules', () => {
  const techniques = new Map(S.SAMPLE_TECHNIQUES.map((t) => [t.id, t]));
  const intents = new Map(S.SAMPLE_INTENTS.map((i) => [i.id, i]));

  it('manual unlocks resolve and point back to their manual', () => {
    for (const m of S.SAMPLE_MANUALS) {
      for (const u of m.unlocks) {
        const t = techniques.get(u.technique);
        expect(t, `${m.id} → ${u.technique}`).toBeDefined();
        expect(t!.manual).toBe(m.id);
        expect(u.mastery).toBeGreaterThanOrEqual(0);
        expect(u.mastery).toBeLessThanOrEqual(100);
      }
    }
  });

  it('technique roles carry their role-specific data', () => {
    for (const t of S.SAMPLE_TECHNIQUES) {
      expect(t.stances.length, t.id).toBeGreaterThan(0);
      if (t.role === 'counter_art') expect(t.answers?.length, t.id).toBeGreaterThan(0);
      if (t.role === 'passive') expect(t.modifiers?.length, t.id).toBeGreaterThan(0);
      if (t.role === 'active') expect(t.effects.length, t.id).toBeGreaterThan(0);
    }
  });

  it('counter-arts answer only classes they genuinely upgrade (docs/05 §4.3)', () => {
    // An answered class must be 'mitigate' or 'neutral' in every stance the art
    // can occupy: never already 'counter' (redundant) and never 'exposed' (forbidden).
    for (const t of S.SAMPLE_TECHNIQUES) {
      if (t.role !== 'counter_art') continue;
      for (const cls of t.answers ?? []) {
        for (const stance of t.stances) {
          const outcome = counterMatrix[cls][stance];
          expect(['mitigate', 'neutral'], `${t.id} answers ${cls} in ${stance} (${outcome})`).toContain(outcome);
        }
      }
    }
  });

  it('enemy AI only uses intents the enemy owns', () => {
    for (const e of S.SAMPLE_ENEMIES) {
      for (const i of e.intents) expect(intents.has(i), `${e.id} → ${i}`).toBe(true);
      const used =
        e.ai.kind === 'sequence'
          ? e.ai.sequence
          : e.ai.kind === 'weighted'
            ? e.ai.pool.map((p) => p.intent)
            : [...e.ai.rules.map((r) => r.intent), ...e.ai.fallback.map((p) => p.intent)];
      for (const i of used) expect(e.intents, `${e.id} AI uses ${i}`).toContain(i);
    }
  });

  it('chant intents wind up and are interruptible', () => {
    for (const i of S.SAMPLE_INTENTS.filter((x) => x.class === 'chant')) {
      expect(i.windup).toBeGreaterThanOrEqual(1);
      expect(i.interruptible).toBe(true);
    }
  });

  it('zone maps are rectangular, fully legended, in-bounds and spawnable', () => {
    for (const z of S.SAMPLE_ZONES) {
      const { width, height, terrain, heights, legend } = z.map;
      expect(terrain).toHaveLength(height);
      expect(heights).toHaveLength(height);
      terrain.forEach((row, y) => {
        expect(row.length, `${z.id} terrain row ${y}`).toBe(width);
        for (const ch of row) expect(legend[ch], `${z.id} legend '${ch}'`).toBeDefined();
      });
      heights.forEach((row, y) => expect(row, `${z.id} height row ${y}`).toMatch(new RegExp(`^[0-9]{${width}}$`)));
      const inBounds = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x < width && p.y < height;
      for (const o of z.interactables) expect(inBounds(o.at), o.id).toBe(true);
      for (const p of z.props) expect(inBounds(p.at), p.prop).toBe(true);
      for (const e of z.exits) for (const t of e.tiles) expect(inBounds(t)).toBe(true);
      const spawnTile = legend[terrain[z.spawn.y]![z.spawn.x]!];
      expect(spawnTile?.walkable, `${z.id} spawn walkable`).toBe(true);
    }
  });

  it('recipes have valid heat bands and herb drops', () => {
    for (const r of S.SAMPLE_RECIPES) {
      for (const p of r.phases) {
        expect(p.band[0]).toBeLessThan(p.band[1]);
        expect(p.band[0]).toBeGreaterThanOrEqual(0);
        expect(p.band[1]).toBeLessThanOrEqual(1000);
        if (p.dropHerb !== null) expect(r.herbs[p.dropHerb]).toBeDefined();
      }
    }
  });

  it('minigame tiers ascend and grade thresholds ascend', () => {
    for (const m of S.SAMPLE_MINIGAMES) {
      const tiers = m.tiers.map((t) => t.tier);
      expect([...tiers].sort((a, b) => a - b)).toEqual(tiers);
      expect(m.grades.C).toBeLessThan(m.grades.B);
      expect(m.grades.B).toBeLessThan(m.grades.A);
      expect(m.grades.A).toBeLessThan(m.grades.S);
    }
  });

  it('setback stages ascend within max', () => {
    for (const s of S.SAMPLE_SETBACKS) {
      const at = s.stages.map((st) => st.atLeast);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
      for (const a of at) expect(a).toBeLessThanOrEqual(s.max);
      if (s.fatalAt !== null) expect(s.fatalAt).toBeLessThanOrEqual(s.max);
    }
  });

  it('dialogue entries and choices point at real nodes', () => {
    for (const d of S.SAMPLE_DIALOGUES) {
      for (const e of d.entries) expect(d.nodes[e.node], `${d.id} entry ${e.node}`).toBeDefined();
      for (const node of Object.values(d.nodes)) {
        for (const c of node.choices) {
          if (c.next !== null) expect(d.nodes[c.next], `${d.id}.${node.id}.${c.id}`).toBeDefined();
          if (c.fail && c.fail.next !== null) expect(d.nodes[c.fail.next]).toBeDefined();
        }
      }
    }
  });

  it('quest stage ids are unique and transitions resolve', () => {
    for (const q of S.SAMPLE_QUESTS) {
      const ids = q.stages.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of q.stages) for (const n of s.next) expect(ids).toContain(n.stage);
    }
  });

  it('the Drowned Moon is internally consistent (docs/04 §8)', () => {
    const qiyu = S.SAMPLE_QIYU[0]!;
    expect(qiyu.window.days[0]).toBeLessThanOrEqual(qiyu.window.days[1]);
    expect(qiyu.window.days).toEqual([14, 16]);
    expect(qiyu.window.slots).toEqual(['night']);
    expect(qiyu.rewards).toHaveLength(3);
    const clueIds = new Set(S.SAMPLE_CLUES.map((c) => c.id));
    for (const c of qiyu.clues) expect(clueIds.has(c)).toBe(true);
    for (const c of S.SAMPLE_CLUES.filter((x) => x.qiyu === qiyu.id)) expect(qiyu.clues).toContain(c.id);
  });

  it('assessment config matches core constants', () => {
    expect(S.SAMPLE_ASSESSMENT.seats).toBe(INNER_SECT_SEATS);
    expect(S.SAMPLE_ASSESSMENT.minLayer).toBe(ASSESSMENT_MIN_LAYER);
  });

  it('memory echoes carry burden; unlock echoes do not', () => {
    for (const e of S.SAMPLE_ECHOES) {
      if (e.kind === 'memory') expect(e.burden).toBeGreaterThan(0);
      else expect(e.burden).toBe(0);
    }
  });
});
