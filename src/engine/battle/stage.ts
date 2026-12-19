/**
 * @module engine/battle/stage
 * The pure half of the battle scene (docs/02 §4, docs/05 §9): turns an
 * ArenaDef into a diorama plan (the zone builder's own columns, props and
 * framing), and a perceived battle into placed actors with their resting
 * animation and telegraph styling. No three.js here, so Vitest pins the
 * staging decisions (sides, mirroring, poses, banner colours).
 *
 * Coordinates: arena data is authored centred on the world origin; the
 * stage plan lives in tile space (0…width, 0…depth) like a zone. `toStage`
 * converts, so the scene can share the diorama lighting rig unchanged.
 */
import { HEIGHT_STEP_UNITS, heightAt } from '../../core/world/zones.ts';
import type { PerceivedBattle, PerceivedCombatant } from '../../core/scrutiny/perceiveBattle.ts';
import type { CombatantId, IntentClass, Side, SpriteId, Stance } from '../../core/schema/index.ts';
import type { TerrainKind, TileDef, ZoneDef } from '../../core/schema/world.ts';
import { PLAYER_SPRITE, pixelArt } from '../assets/manifest.ts';
import type { ArenaDef, Hex, Vec3 } from '../assets/schema.ts';
import { planDiorama, type DioramaPlan } from '../diorama/plan.ts';

const BLOCKING: ReadonlySet<TerrainKind> = new Set<TerrainKind>(['wall', 'rock', 'bamboo', 'water', 'void']);

/** A zone-shaped view of an arena stage, for the diorama builder. */
export function arenaZone(arena: ArenaDef): ZoneDef {
  const { stage } = arena;
  const legend: Record<string, TileDef> = {};
  // Nothing walks a stage; stairs and their landings count as walkable only so the stairs ramp.
  for (const [key, t] of Object.entries(stage.legend)) legend[key] = { terrain: t.terrain, walkable: !BLOCKING.has(t.terrain), ...(t.roof ? { roof: t.roof } : {}) };
  return {
    id: `zone.${arena.id}`,
    name: arena.name,
    hanzi: '',
    summary: '',
    map: { width: stage.terrain[0]?.length ?? 0, height: stage.terrain.length, legend, terrain: stage.terrain, heights: stage.heights },
    props: [],
    interactables: [],
    exits: [],
    arena: arena.id,
    spawn: { x: 0, y: 0 },
    ambience: 'martial',
  };
}

export interface ArenaPlan {
  readonly plan: DioramaPlan;
  /** Add to a centred world position to get stage (tile-space) coordinates. */
  readonly origin: { readonly x: number; readonly z: number };
  /** World y of the ground at a stage x/z (0 off the map). */
  groundAt(x: number, z: number): number;
}

const plans = new Map<string, ArenaPlan>();

/** The arena's stage plan with its props placed (cached per arena). */
export function planArena(arena: ArenaDef): ArenaPlan {
  const hit = plans.get(arena.id);
  if (hit) return hit;
  const zone = arenaZone(arena);
  const base = planDiorama(zone);
  const origin = { x: base.width / 2, z: base.depth / 2 };
  const groundAt = (x: number, z: number): number => (heightAt(zone, Math.floor(x), Math.floor(z)) ?? 0) * HEIGHT_STEP_UNITS;
  const props = arena.props.map((p) => {
    const x = p.position[0] + origin.x;
    const z = p.position[2] + origin.z;
    return { prop: p.prop, x, z, y: groundAt(x, z) + p.position[1], interactable: null };
  });
  const out: ArenaPlan = { plan: { ...base, props }, origin, groundAt };
  plans.set(arena.id, out);
  return out;
}

export function toStage(v: Vec3, origin: ArenaPlan['origin']): [number, number, number] {
  return [v[0] + origin.x, v[1], v[2] + origin.z];
}

// ── Actors ───────────────────────────────────────────────────────────────────

/** Telegraph banners (docs/05 §3): one colour and one glyph per intent class. */
export const INTENT_STYLE: Readonly<Record<IntentClass, { readonly glyph: string; readonly color: Hex; readonly label: string }>> = {
  heavy: { glyph: '斩', color: '#d0391f', label: 'Heavy' },
  feint: { glyph: '诈', color: '#e6a23a', label: 'Feint' },
  qi: { glyph: '掌', color: '#9a63e0', label: 'Qi' },
  chant: { glyph: '咒', color: '#2fb3a6', label: 'Chant' },
  strike: { glyph: '击', color: '#9aa0a6', label: 'Strike' },
};

export const STANCE_GLYPH: Readonly<Record<Stance, string>> = { sword: '剑', guard: '守', evade: '闪', disrupt: '破' };

export interface StagedActor {
  readonly id: CombatantId;
  readonly side: Side;
  readonly name: string;
  readonly sprite: SpriteId;
  /** Stage-space feet position. */
  readonly position: readonly [number, number, number];
  /** Sprites face screen-left; enemies (on the left) turn to face the allies. */
  readonly mirror: boolean;
  /** Resting animation (a beat may play over it). */
  readonly anim: string;
  readonly defeated: boolean;
  readonly protagonist: boolean;
}

/** The animation a combatant holds between beats. */
export function restingAnim(c: PerceivedCombatant, anims: readonly string[]): string {
  const has = (a: string) => anims.includes(a);
  if (c.defeated) return has('stagger') ? 'stagger' : 'idle';
  if (c.statuses.some((s) => s.status === 'stagger') && has('stagger')) return 'stagger';
  if (c.kind === 'protagonist' && c.stance && has(`stance_${c.stance}`)) return `stance_${c.stance}`;
  const cls = c.telegraph?.class;
  if ((cls === 'chant' || cls === 'qi') && has('cast')) return 'cast';
  return has('ready') ? 'ready' : 'idle';
}

export function spriteFor(c: PerceivedCombatant): SpriteId {
  return c.kind === 'protagonist' || !c.sprite ? PLAYER_SPRITE : c.sprite;
}

function slotOf(arena: ArenaDef, side: Side, slot: number): Vec3 {
  const slots = side === 'enemies' ? arena.enemySlots : arena.allySlots;
  return slots[slot] ?? slots[0] ?? [0, 0, 0];
}

/**
 * Every combatant on its formation slot, in stage space. Each side is slid
 * along z so its occupied slots centre on the ring (a lone duellist stands
 * mid-stage, not on the edge of a six-man formation).
 */
export function stageActors(battle: PerceivedBattle, arena: ArenaDef, plan: ArenaPlan): StagedActor[] {
  const shift = new Map<Side, number>();
  for (const side of ['allies', 'enemies'] as const) {
    const zs = battle.combatants.filter((c) => c.side === side).map((c) => slotOf(arena, side, c.slot)[2]);
    shift.set(side, zs.length > 0 ? -zs.reduce((a, b) => a + b, 0) / zs.length : 0);
  }
  return battle.combatants.map((c) => {
    const at = slotOf(arena, c.side, c.slot);
    const [x, , z0] = toStage(at, plan.origin);
    const z = z0 + (shift.get(c.side) ?? 0);
    const sprite = spriteFor(c);
    const anims = Object.keys(pixelArt(sprite)?.frames ?? {});
    return {
      id: c.id,
      side: c.side,
      name: c.name,
      sprite,
      position: [x, plan.groundAt(x, z), z],
      mirror: c.side === 'enemies',
      anim: restingAnim(c, anims),
      defeated: c.defeated,
      protagonist: c.kind === 'protagonist',
    };
  });
}
