/**
 * @module core/content/validate
 * Build-time integrity of a complete ContentDB (docs/01 §7.1, docs/07 §14,
 * docs/08 M1). Returns human-readable problems; an empty list means every
 * consumer (reducer, bots, UI) may trust the content. Never throws.
 *
 *  1. Namespaces: every registry entry id carries its registry's namespace.
 *  2. References: every namespaced id string anywhere in content (effects,
 *     conditions, modifiers, tables, prose fields that hold ids) resolves to
 *     a defined entry, or is listed in the caller's pending ledger. Ledger
 *     entries that have since been defined are problems too: it only shrinks.
 *     `flag.*` is free-form; `sprite.*` and `arena.*` belong to the engine.
 *  3. Structure: manuals ↔ techniques agree; realm layers are contiguous; the
 *     Assessment layer exists; zones spawn on walkable ground; dialogue and
 *     quest graphs are closed (quest_stage effects/conditions name real stages); setback stages and minigame grades ascend;
 *     ranges are ordered; guaranteed Qiyu windows are satisfiable; combat
 *     (M3): encounter formations fit and do not overlap, enemies own every
 *     intent their AI uses, chants wind up, talismans cast talisman techniques.
 */
import { windowCandidateDays } from '../calendar/weather.ts';
import { FORMATION_SLOTS } from '../constants.ts';
import { validateZone, validateZoneLinks } from '../world/zoneValidate.ts';
import type { ContentDB, IntRange } from '../schema/index.ts';

export const ID_NAMESPACES = [
  'origin', 'root', 'trait', 'fate', 'echo', 'know', 'item', 'recipe', 'manual', 'tech', 'intent',
  'enemy', 'enc', 'arena', 'npc', 'zone', 'obj', 'dlg', 'quest', 'clue', 'qiyu', 'flag', 'exp',
  'chore', 'sprite',
] as const;
export type IdNamespace = (typeof ID_NAMESPACES)[number];

/** Namespaces content may reference without a ContentDB definition. */
export const EXEMPT_NAMESPACES: ReadonlySet<IdNamespace> = new Set(['flag', 'sprite', 'arena']);

const ID_PATTERN = new RegExp(`^(${ID_NAMESPACES.join('|')})\\.[a-z0-9_]+$`);

/** Registries whose ids are namespaced, and the namespace each must use. */
const REGISTRY_NAMESPACES = {
  roots: 'root',
  origins: 'origin',
  traits: 'trait',
  fateTags: 'fate',
  items: 'item',
  techniques: 'tech',
  manuals: 'manual',
  intents: 'intent',
  enemies: 'enemy',
  encounters: 'enc',
  recipes: 'recipe',
  zones: 'zone',
  npcs: 'npc',
  rivals: 'npc',
  chores: 'chore',
  expeditions: 'exp',
  qiyu: 'qiyu',
  clues: 'clue',
  dialogues: 'dlg',
  quests: 'quest',
  knowledge: 'know',
  echoes: 'echo',
} as const satisfies Partial<Record<keyof ContentDB, IdNamespace>>;
type NamespacedRegistry = keyof typeof REGISTRY_NAMESPACES;

export function isNamespacedId(value: string): boolean {
  return ID_PATTERN.test(value);
}

/** Every id the ContentDB defines (registry ids plus zone interactables). */
export function definedIds(db: ContentDB): Set<string> {
  const out = new Set<string>();
  for (const key of Object.keys(REGISTRY_NAMESPACES) as NamespacedRegistry[]) for (const e of db[key].all) out.add(e.id);
  for (const zone of db.zones.all) for (const obj of zone.interactables) out.add(obj.id);
  return out;
}

/** Every namespaced id string in `value`, including object keys. */
export function collectIds(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (typeof value === 'string') {
    if (ID_PATTERN.test(value)) out.add(value);
  } else if (Array.isArray(value)) {
    for (const v of value) collectIds(v, out);
  } else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (ID_PATTERN.test(k)) out.add(k);
      collectIds(v, out);
    }
  }
  return out;
}

/** The content a run can reach, as one plain value (registries flattened). */
function contentEntries(db: ContentDB): [string, unknown][] {
  const out: [string, unknown][] = [];
  for (const [key, value] of Object.entries(db)) {
    const all = (value as { all?: unknown }).all;
    out.push([key, Array.isArray(all) ? all : value]);
  }
  return out;
}

/** Every `{ kind: 'quest_stage', quest, stage }` effect or condition in `value`. */
function collectQuestStages(value: unknown, out: { quest: string; stage: string }[] = []): { quest: string; stage: string }[] {
  if (Array.isArray(value)) for (const v of value) collectQuestStages(v, out);
  else if (value !== null && typeof value === 'object') {
    const o = value as { kind?: unknown; quest?: unknown; stage?: unknown };
    if (o.kind === 'quest_stage' && typeof o.quest === 'string' && typeof o.stage === 'string')
      out.push({ quest: o.quest, stage: o.stage });
    for (const v of Object.values(value)) collectQuestStages(v, out);
  }
  return out;
}

export interface ValidateContentOptions {
  /** Ids later milestones will author (the test-owned ledger, docs/07 §14.2). */
  readonly pending?: ReadonlySet<string>;
}

export function validateContent(db: ContentDB, options: ValidateContentOptions = {}): string[] {
  const problems: string[] = [];
  const pending = options.pending ?? new Set<string>();
  const defined = definedIds(db);

  // 1. Namespaces.
  for (const [key, ns] of Object.entries(REGISTRY_NAMESPACES) as [NamespacedRegistry, IdNamespace][]) {
    for (const e of db[key].all) if (!e.id.startsWith(`${ns}.`)) problems.push(`${key}: id ${e.id} is not in namespace ${ns}.*`);
  }
  const objs = db.zones.all.flatMap((z) => z.interactables.map((o) => o.id));
  for (const id of objs) if (!id.startsWith('obj.')) problems.push(`zones: interactable ${id} is not in namespace obj.*`);
  if (new Set(objs).size !== objs.length) problems.push('zones: interactable ids must be unique across zones');

  // 2. References.
  for (const [key, value] of contentEntries(db)) {
    for (const id of collectIds(value)) {
      const ns = id.slice(0, id.indexOf('.')) as IdNamespace;
      if (EXEMPT_NAMESPACES.has(ns) || defined.has(id) || pending.has(id)) continue;
      problems.push(`${key}: dangling reference ${id}`);
    }
  }
  for (const id of pending) if (defined.has(id)) problems.push(`pending ledger: ${id} is defined now; remove it`);

  // 3. Structure.
  checkStructure(db, problems, pending);
  return problems;
}

const ordered = (r: IntRange): boolean => r[0] <= r[1];

function checkStructure(db: ContentDB, problems: string[], pending: ReadonlySet<string>): void {
  const p = (msg: string): void => void problems.push(msg);

  for (const m of db.manuals.all) {
    for (const u of m.unlocks) {
      const t = db.techniques.find(u.technique);
      if (t && t.manual !== m.id) p(`manuals: ${m.id} unlocks ${t.id}, whose manual is ${String(t.manual)}`);
      if (u.mastery < 0 || u.mastery > 100) p(`manuals: ${m.id} unlock mastery ${u.mastery} is outside 0–100`);
    }
  }
  for (const t of db.techniques.all) {
    const m = t.manual === null ? null : db.manuals.find(t.manual);
    if (m && !m.unlocks.some((u) => u.technique === t.id)) p(`techniques: ${t.id} names ${m.id}, which never unlocks it`);
    if (t.stances.length === 0) p(`techniques: ${t.id} has no stance`);
  }

  db.realmLayers.forEach((l, i) => {
    if (l.layer !== i + 1) p(`realmLayers: entry ${i} is layer ${l.layer}, expected ${i + 1}`);
    if (!(l.progressToNext > 0)) p(`realmLayers: layer ${l.layer} needs progressToNext > 0`);
  });
  const { assessment } = db;
  if (assessment.minLayer < 1 || assessment.minLayer > db.realmLayers.length)
    p(`assessment: minLayer ${assessment.minLayer} is not a realm layer`);
  if (assessment.seats < 1) p('assessment: needs at least one seat');

  if (db.zones.all.length === 0) p('zones: the first zone is the starting zone; there are none');
  // Map legality, reachability and exit symmetry (docs/03 §7, core/world/zones.ts).
  for (const z of db.zones.all) for (const problem of validateZone(z)) p(`zones: ${problem}`);
  for (const problem of validateZoneLinks(db.zones.all, (id) => pending.has(id))) p(`zones: ${problem}`);

  for (const d of db.dialogues.all) {
    const has = (node: string | null): boolean => node === null || node in d.nodes;
    for (const e of d.entries) if (!has(e.node)) p(`dialogues: ${d.id} entry → missing node ${e.node}`);
    for (const [key, node] of Object.entries(d.nodes)) {
      if (node.id !== key) p(`dialogues: ${d.id} node key ${key} holds node ${node.id}`);
      for (const c of node.choices) {
        if (!has(c.next)) p(`dialogues: ${d.id}/${key}/${c.id} → missing node ${String(c.next)}`);
        if (c.fail && !has(c.fail.next)) p(`dialogues: ${d.id}/${key}/${c.id} fail → missing node ${String(c.fail.next)}`);
      }
    }
  }

  for (const q of db.quests.all) {
    const ids = q.stages.map((s) => s.id);
    if (ids.length === 0) p(`quests: ${q.id} has no stages`);
    if (new Set(ids).size !== ids.length) p(`quests: ${q.id} stage ids must be unique`);
    for (const s of q.stages) {
      for (const n of s.next) if (!ids.includes(n.stage)) p(`quests: ${q.id}/${s.id} → missing stage ${n.stage}`);
    }
  }

  // Effects and conditions that name a quest stage must name a real one.
  for (const [key, value] of contentEntries(db)) {
    for (const ref of collectQuestStages(value)) {
      const quest = db.quests.find(ref.quest as never);
      if (quest && !quest.stages.some((s) => s.id === ref.stage)) p(`${key}: ${ref.quest} has no stage ${ref.stage}`);
    }
  }

  for (const s of db.setbacks.all) {
    let last = 0;
    for (const st of s.stages) {
      if (st.atLeast <= last || st.atLeast > s.max) p(`setbacks: ${s.id} stage ${st.label} at ${st.atLeast} is out of order`);
      last = st.atLeast;
    }
    if (s.fatalAt !== null && s.fatalAt > s.max) p(`setbacks: ${s.id} fatalAt ${s.fatalAt} exceeds max ${s.max}`);
  }

  checkCultivation(db, p);
  checkCombat(db, p);
  for (const x of db.expeditions.all) {
    if (x.table.length === 0) p(`expeditions: ${x.id} has an empty node table`);
    if (!ordered(x.nodes) || x.nodes[0] < 1) p(`expeditions: ${x.id} node range is invalid`);
    if (x.minLayer < 1 || x.minLayer > db.realmLayers.length) p(`expeditions: ${x.id} minLayer is not a realm layer`);
  }
  for (const c of db.chores.all) if (!ordered(c.merit)) p(`chores: ${c.id} merit range is reversed`);
  for (const q of db.qiyu.all) {
    if (q.guaranteeWindow && windowCandidateDays(q.window).length === 0)
      p(`qiyu: ${q.id} guarantees a weather span no day can satisfy`);
    if (q.window.weathers.length === 0) p(`qiyu: ${q.id} weather span names no weather`);
  }
  for (const o of db.origins.all) for (const g of o.startingItems) if (g.qty < 1) p(`origins: ${o.id} gives ${g.qty} × ${g.item}`);
}

/** Minigames, recipes and scripture lattices (docs/04 §3–§5). */
function checkCultivation(db: ContentDB, p: (msg: string) => void): void {
  for (const m of db.minigames.all) {
    const g = m.grades;
    if (!(g.C < g.B && g.B < g.A && g.A < g.S)) p(`minigames: ${m.id} grade thresholds must ascend C < B < A < S`);
    if (m.tiers.length === 0) p(`minigames: ${m.id} has no tiers`);
    const tiers = m.tiers.map((t) => t.tier);
    if (tiers.some((t, i) => t < 1 || t > 5 || (i > 0 && t <= (tiers[i - 1] ?? 0)))) p(`minigames: ${m.id} tiers must ascend within 1–5`);
  }
  for (const r of db.recipes.all) {
    const out = db.items.find(r.output);
    if (out && out.kind !== 'pill') p(`recipes: ${r.id} must yield a pill`);
    if (r.herbs.length === 0) p(`recipes: ${r.id} uses no herbs`);
    for (const h of r.herbs) if (db.items.find(h.herb)?.kind !== 'herb' && db.items.find(h.herb)) p(`recipes: ${r.id} uses ${h.herb}, not a herb`);
    if (r.phases.length === 0) p(`recipes: ${r.id} has no heat phases`);
    for (const ph of r.phases) {
      if (!(0 <= ph.band[0] && ph.band[0] < ph.band[1] && ph.band[1] <= 1000)) p(`recipes: ${r.id} heat band ${ph.band.join('–')} is invalid`);
      if (ph.dropHerb !== null && !r.herbs[ph.dropHerb]) p(`recipes: ${r.id} drops herb ${ph.dropHerb}, which it does not use`);
      if (!(ph.durationTicks > 0)) p(`recipes: ${r.id} has a phase without ticks`);
    }
  }
  // A Latin-square lattice of opposite bagua pairs needs an even size; the five phases cap wuxing at five.
  for (const m of db.manuals.all) {
    const z = m.puzzle;
    if (z.glyphs === 'bagua' && z.size % 2 !== 0) p(`manuals: ${m.id} bagua lattices need an even size`);
    if (z.glyphs === 'wuxing' && z.size > 5) p(`manuals: ${m.id} wuxing lattices hold at most five glyphs`);
    if (z.givens < 0 || z.givens >= z.size * z.size) p(`manuals: ${m.id} givens must leave cells to fill`);
  }
}

/** Combat structure (docs/05): formations, AI intents, chants, talismans, Counter-Arts. */
function checkCombat(db: ContentDB, p: (msg: string) => void): void {
  for (const e of db.encounters.all) {
    if (e.enemies.length === 0) p(`encounters: ${e.id} has no enemies`);
    const enemySlots = e.enemies.map((x) => x.slot);
    const allySlots = e.allies.map((x) => x.slot);
    if (new Set(enemySlots).size !== enemySlots.length) p(`encounters: ${e.id} puts two enemies in one slot`);
    if (new Set(allySlots).size !== allySlots.length) p(`encounters: ${e.id} puts two allies in one slot`);
    if (enemySlots.some((s) => s < 0 || s >= FORMATION_SLOTS.enemies)) p(`encounters: ${e.id} enemy slot outside 0..${FORMATION_SLOTS.enemies - 1}`);
    // Ally slot 0 belongs to the protagonist.
    if (allySlots.some((s) => s < 1 || s >= FORMATION_SLOTS.allies)) p(`encounters: ${e.id} ally slot outside 1..${FORMATION_SLOTS.allies - 1}`);
    for (const a of e.allies) if (!db.rivals.find(a.npc)) p(`encounters: ${e.id} ally ${a.npc} has no combat profile (rival)`);
  }
  for (const e of db.enemies.all) {
    if (e.intents.length === 0) p(`enemies: ${e.id} has no intents`);
    const used =
      e.ai.kind === 'sequence'
        ? e.ai.sequence
        : e.ai.kind === 'weighted'
          ? e.ai.pool.map((x) => x.intent)
          : [...e.ai.rules.map((r) => r.intent), ...e.ai.fallback.map((x) => x.intent)];
    for (const i of used) if (!e.intents.includes(i)) p(`enemies: ${e.id} AI uses ${i}, which it does not own`);
    if (e.ai.kind === 'rules' && e.ai.fallback.length === 0) p(`enemies: ${e.id} rules AI needs a fallback`);
  }
  for (const i of db.intents.all) {
    if (i.class === 'chant' && (i.windup < 1 || !i.interruptible)) p(`intents: ${i.id} chants must wind up and be interruptible`);
    if (i.windup < 0) p(`intents: ${i.id} has a negative windup`);
    if (!(i.delayMult > 0)) p(`intents: ${i.id} needs delayMult > 0`);
  }
  for (const t of db.techniques.all) {
    if (!(t.delayMult > 0)) p(`techniques: ${t.id} needs delayMult > 0`);
    if (t.role === 'counter_art' && !(t.answers && t.answers.length > 0)) p(`techniques: ${t.id} is a Counter-Art that answers nothing`);
    if (t.role === 'passive' && !(t.modifiers && t.modifiers.length > 0)) p(`techniques: ${t.id} is a passive without modifiers`);
    if (t.tags.includes('talisman') && t.manual !== null) p(`techniques: talisman cast ${t.id} must have no manual`);
  }
  for (const item of db.items.all) {
    if (item.kind !== 'talisman') continue;
    const t = db.techniques.find(item.technique);
    if (t && !t.tags.includes('talisman')) p(`items: ${item.id} burns ${t.id}, which is not a talisman cast`);
  }
}
