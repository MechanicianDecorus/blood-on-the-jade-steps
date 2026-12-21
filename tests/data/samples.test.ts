/**
 * Integrity of src/data/samples.ts (mirrored in docs/07 §14), plus the
 * structural rules of the combat registries that grew out of it at M3.
 *
 * Every namespaced id the samples mention must either be defined in the
 * ContentDB (samples plus authored registries), or appear in PENDING_REFERENCES
 * (tests/data/pending.ts), the explicit ledger of content later milestones must
 * author. Burn it down; never grow it silently. The whole ContentDB gets the
 * same check in tests/core/content/validate.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { ASSESSMENT_MIN_LAYER, INNER_SECT_SEATS } from '../../src/core';
import { EXEMPT_NAMESPACES, collectIds, definedIds } from '../../src/core/content/validate';
import { buildContentDB, counterMatrix } from '../../src/data';
import { ENEMIES } from '../../src/data/enemies';
import { INTENTS } from '../../src/data/intents';
import { MANUALS } from '../../src/data/manuals';
import { MINIGAMES } from '../../src/data/minigames';
import { RECIPES } from '../../src/data/recipes';
import { CLUES, QIYU } from '../../src/data/qiyu';
import * as S from '../../src/data/samples';
import { SETBACKS } from '../../src/data/setbacks';
import { TECHNIQUES } from '../../src/data/techniques';
import { PENDING_REFERENCES } from './pending';

const allSamples = Object.values(S);
const db = buildContentDB();
const defined = definedIds(db);

describe('sample content: reference integrity', () => {
  it('every referenced id is defined or explicitly pending', () => {
    const dangling = [...collectIds(allSamples)].filter(
      (id) => !defined.has(id) && !PENDING_REFERENCES.has(id) && !EXEMPT_NAMESPACES.has(id.split('.')[0] as never),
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

// Combat content left the samples for its own registries at M3; the same rules hold.
describe('sample content: structural rules', () => {
  const techniques = new Map(TECHNIQUES.map((t) => [t.id, t]));
  const intents = new Map(INTENTS.map((i) => [i.id, i]));

  it('manual unlocks resolve and point back to their manual', () => {
    for (const m of MANUALS) {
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
    for (const t of TECHNIQUES) {
      expect(t.stances.length, t.id).toBeGreaterThan(0);
      if (t.role === 'counter_art') expect(t.answers?.length, t.id).toBeGreaterThan(0);
      if (t.role === 'passive') expect(t.modifiers?.length, t.id).toBeGreaterThan(0);
      if (t.role === 'active') expect(t.effects.length, t.id).toBeGreaterThan(0);
    }
  });

  it('counter-arts answer only classes they genuinely upgrade (docs/05 §4.3)', () => {
    // An answered class must be 'mitigate' or 'neutral' in every stance the art
    // can occupy: never already 'counter' (redundant) and never 'exposed' (forbidden).
    for (const t of TECHNIQUES) {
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
    for (const e of ENEMIES) {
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
    for (const i of INTENTS.filter((x) => x.class === 'chant')) {
      expect(i.windup).toBeGreaterThanOrEqual(1);
      expect(i.interruptible).toBe(true);
    }
  });

  it('recipes have valid heat bands and herb drops', () => {
    for (const r of RECIPES) {
      for (const p of r.phases) {
        expect(p.band[0]).toBeLessThan(p.band[1]);
        expect(p.band[0]).toBeGreaterThanOrEqual(0);
        expect(p.band[1]).toBeLessThanOrEqual(1000);
        if (p.dropHerb !== null) expect(r.herbs[p.dropHerb]).toBeDefined();
      }
    }
  });

  it('minigame tiers ascend and grade thresholds ascend', () => {
    for (const m of MINIGAMES) {
      const tiers = m.tiers.map((t) => t.tier);
      expect([...tiers].sort((a, b) => a - b)).toEqual(tiers);
      expect(m.grades.C).toBeLessThan(m.grades.B);
      expect(m.grades.B).toBeLessThan(m.grades.A);
      expect(m.grades.A).toBeLessThan(m.grades.S);
    }
  });

  it('setback stages ascend within max', () => {
    for (const s of SETBACKS) {
      const at = s.stages.map((st) => st.atLeast);
      expect([...at].sort((a, b) => a - b)).toEqual(at);
      for (const a of at) expect(a).toBeLessThanOrEqual(s.max);
      if (s.fatalAt !== null) expect(s.fatalAt).toBeLessThanOrEqual(s.max);
    }
  });

  it('dialogue entries and choices point at real nodes', () => {
    for (const d of db.dialogues.all) {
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
    for (const q of db.quests.all) {
      const ids = q.stages.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of q.stages) for (const n of s.next) expect(ids).toContain(n.stage);
    }
  });

  it('the Drowned Moon is internally consistent (docs/04 §8)', () => {
    const qiyu = QIYU[0]!;
    expect(qiyu.window.days[0]).toBeLessThanOrEqual(qiyu.window.days[1]);
    expect(qiyu.window.days).toEqual([14, 16]);
    expect(qiyu.window.slots).toEqual(['night']);
    expect(qiyu.window.weathers).toEqual(['clear', 'mist']);
    expect(qiyu.trial).toMatchObject({ strokes: 7, showTicksPerStroke: 40, inputWindowTicks: 18, tolerance: 1, moonlightTicks: 2400, doubleFrom: 5 });
    expect(qiyu.rewards.map((r) => r.kind)).toEqual(['manual', 'relic', 'forbidden_art']);
    const clueIds = new Set(CLUES.map((c) => c.id));
    for (const c of qiyu.clues) expect(clueIds.has(c)).toBe(true);
    for (const c of CLUES.filter((x) => x.qiyu === qiyu.id)) expect(qiyu.clues).toContain(c.id);
    for (const c of qiyu.locationClues) expect(qiyu.clues).toContain(c);
    expect(qiyu.locationClues).toEqual(['clue.sweepers_lament', 'clue.pavilion_marginalia']);
    expect(CLUES.every((c) => c.memorable)).toBe(true);
    const bonus = Object.fromEntries(CLUES.flatMap((c) => (c.trialBonus ? [[c.id, c.trialBonus]] : [])));
    expect(bonus).toEqual({
      'clue.stele_rubbing': { kind: 'moonlight', amount: 600 },
      'clue.silver_scale': { kind: 'tolerance', amount: 1 },
      'clue.yue_ballad': { kind: 'preview', amount: 1 },
    });
  });

  it('assessment config matches core constants', () => {
    expect(db.assessment.seats).toBe(INNER_SECT_SEATS);
    expect(db.assessment.minLayer).toBe(ASSESSMENT_MIN_LAYER);
  });

  it('memory echoes carry burden; unlock echoes do not', () => {
    for (const e of db.echoes.all) {
      if (e.kind === 'memory') expect(e.burden).toBeGreaterThan(0);
      else expect(e.burden).toBe(0);
    }
  });
});
