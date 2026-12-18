/**
 * @module core/world/zones
 * Walkability and free-roam movement over text-authored zone maps (docs/03 §3.1
 * and §7, docs/02 §3.1). The engine renders the SAME map through these
 * queries, so the sim and the diorama can never disagree about where the
 * player may stand.
 *
 * Height rules: a height digit is one step of 0.5 world units. Two walkable
 * neighbours may differ by at most one step, or by two when either is a
 * `stairs` tile (a stair ramps from its own digit up to its highest walkable
 * neighbour). `validateZone` refuses maps where a walkable neighbour pair is
 * not traversable, so a legal map never hides an invisible wall.
 *
 * Exits: stepping ONTO an exit tile moves the player to `arrive` in the
 * target zone, facing `exit.facing`. `validateZoneLinks` proves exits are
 * bidirectional and land next to the way back.
 *
 * Examining (`examineInteractable`) is free: it reads public text, checks the
 * `available` condition, and records a per-slot dedupe key. Scrutiny checks
 * (hidden truth) are M5 and never surface here.
 */
import { evaluateCondition } from '../rules/conditions.ts';
import type {
  ContentDB,
  Facing,
  InteractableDef,
  InteractableId,
  RunSaveState,
  TerrainKind,
  TileDef,
  TilePos,
  ZoneDef,
  ZoneExitDef,
  ZoneId,
} from '../schema/index.ts';
import { FACINGS } from '../schema/index.ts';

export type Location = RunSaveState['world']['location'];

export const TERRAIN_KINDS = [
  'void',
  'flagstone',
  'packed_earth',
  'grass',
  'moss',
  'wood_deck',
  'water',
  'shallow_water',
  'stairs',
  'wall',
  'bamboo',
  'rock',
] as const satisfies readonly TerrainKind[];
// Compile-time proof the tuple lists every TerrainKind.
true satisfies [Exclude<TerrainKind, (typeof TERRAIN_KINDS)[number]>] extends [never] ? true : false;

/** One height digit, in world units (docs/02 §1). */
export const HEIGHT_STEP_UNITS = 0.5;
/** Largest height difference (in steps) between walkable neighbours. */
export const STEP_MAX_RISE = 1;
/** A stairs tile bridges up to two steps (one world unit). */
export const STAIRS_MAX_RISE = 2;
/** Chebyshev distance from which an interactable can be examined. */
export const EXAMINE_REACH = 1;

export const DIRECTION_DELTAS: Readonly<Record<Facing, { readonly dx: number; readonly dy: number }>> = {
  n: { dx: 0, dy: -1 },
  e: { dx: 1, dy: 0 },
  s: { dx: 0, dy: 1 },
  w: { dx: -1, dy: 0 },
};

// ── Tile queries ─────────────────────────────────────────────────────────────
export function inBounds(zone: ZoneDef, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < zone.map.width && y < zone.map.height;
}

export function tileAt(zone: ZoneDef, x: number, y: number): TileDef | null {
  if (!inBounds(zone, x, y)) return null;
  const key = zone.map.terrain[y]?.[x];
  return key === undefined ? null : (zone.map.legend[key] ?? null);
}

/** The height digit at (x, y), or null out of bounds / malformed. */
export function heightAt(zone: ZoneDef, x: number, y: number): number | null {
  if (!inBounds(zone, x, y)) return null;
  const ch = zone.map.heights[y]?.[x];
  return ch !== undefined && ch >= '0' && ch <= '9' ? ch.charCodeAt(0) - 48 : null;
}

export function isWalkable(zone: ZoneDef, x: number, y: number): boolean {
  return tileAt(zone, x, y)?.walkable === true;
}

/** Height difference (in steps) two neighbouring tiles may bridge. */
export function maxRiseBetween(a: TileDef, b: TileDef): number {
  return a.terrain === 'stairs' || b.terrain === 'stairs' ? STAIRS_MAX_RISE : STEP_MAX_RISE;
}

/** Can the player step from `from` to the 4-neighbour `to`? */
export function canTraverse(zone: ZoneDef, from: TilePos, to: TilePos): boolean {
  const a = tileAt(zone, from.x, from.y);
  const b = tileAt(zone, to.x, to.y);
  if (!a?.walkable || !b?.walkable) return false;
  const ha = heightAt(zone, from.x, from.y);
  const hb = heightAt(zone, to.x, to.y);
  if (ha === null || hb === null) return false;
  return Math.abs(ha - hb) <= maxRiseBetween(a, b);
}

export function exitAt(zone: ZoneDef, x: number, y: number): ZoneExitDef | null {
  return zone.exits.find((e) => e.tiles.some((t) => t.x === x && t.y === y)) ?? null;
}

export interface StairsProfile {
  /** Height digit of the low landing (the tile's own digit). */
  readonly low: number;
  /** Height digit the ramp climbs to (its highest walkable neighbour, ≤ low + 2). */
  readonly high: number;
  /** Direction of the climb. */
  readonly toward: Facing;
}

/** How a stairs tile ramps (shared by walking heights and the diorama builder). */
export function stairsProfile(zone: ZoneDef, x: number, y: number): StairsProfile | null {
  const tile = tileAt(zone, x, y);
  const low = heightAt(zone, x, y);
  if (tile?.terrain !== 'stairs' || low === null) return null;
  let high = low;
  let toward: Facing = 'n';
  for (const dir of FACINGS) {
    const { dx, dy } = DIRECTION_DELTAS[dir];
    const h = heightAt(zone, x + dx, y + dy);
    if (h === null || !isWalkable(zone, x + dx, y + dy)) continue;
    const capped = Math.min(h, low + STAIRS_MAX_RISE);
    if (capped > high) {
      high = capped;
      toward = dir;
    }
  }
  return { low, high, toward };
}

/** Where a character's feet rest on (x, y), in height steps (stairs: mid-ramp). */
export function standingHeight(zone: ZoneDef, x: number, y: number): number {
  const stairs = stairsProfile(zone, x, y);
  if (stairs) return (stairs.low + stairs.high) / 2;
  return heightAt(zone, x, y) ?? 0;
}

/** Walkable tiles reachable from `start` (row-major booleans; empty start → all false). */
export function reachableTiles(zone: ZoneDef, start: TilePos): boolean[] {
  const { width, height } = zone.map;
  const seen: boolean[] = new Array<boolean>(width * height).fill(false);
  if (!isWalkable(zone, start.x, start.y)) return seen;
  const queue: TilePos[] = [{ x: start.x, y: start.y }];
  seen[start.y * width + start.x] = true;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head] as TilePos;
    for (const dir of FACINGS) {
      const next = { x: cur.x + DIRECTION_DELTAS[dir].dx, y: cur.y + DIRECTION_DELTAS[dir].dy };
      if (!inBounds(zone, next.x, next.y) || seen[next.y * width + next.x]) continue;
      if (!canTraverse(zone, cur, next)) continue;
      seen[next.y * width + next.x] = true;
      queue.push(next);
    }
  }
  return seen;
}

function chebyshev(a: TilePos, b: TilePos): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/** Can a player standing somewhere in `reach` get within EXAMINE_REACH of `at`? */
function reachableNear(zone: ZoneDef, reach: readonly boolean[], at: TilePos): boolean {
  for (let dy = -EXAMINE_REACH; dy <= EXAMINE_REACH; dy++) {
    for (let dx = -EXAMINE_REACH; dx <= EXAMINE_REACH; dx++) {
      const x = at.x + dx;
      const y = at.y + dy;
      if (inBounds(zone, x, y) && reach[y * zone.map.width + x]) return true;
    }
  }
  return false;
}

// ── Map legality (docs/03 §7) ────────────────────────────────────────────────
/** Every problem with one zone's map, exits, spawn and interactables; [] = legal. */
export function validateZone(zone: ZoneDef): string[] {
  const problems: string[] = [];
  const p = (msg: string): void => void problems.push(`${zone.id}: ${msg}`);
  const { width, height, legend, terrain, heights } = zone.map;
  if (!(width > 0 && height > 0)) return [`${zone.id}: map must be at least 1×1`];
  if (terrain.length !== height) p(`terrain has ${terrain.length} rows, expected ${height}`);
  if (heights.length !== height) p(`heights has ${heights.length} rows, expected ${height}`);
  terrain.forEach((row, y) => row.length !== width && p(`terrain row ${y} is ${row.length} wide, expected ${width}`));
  heights.forEach((row, y) => row.length !== width && p(`heights row ${y} is ${row.length} wide, expected ${width}`));
  if (problems.length > 0) return problems;

  const used = new Set<string>();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const key = terrain[y]?.[x] ?? '';
      used.add(key);
      if (!(key in legend)) p(`unknown legend key "${key}" at ${x},${y}`);
      if (heightAt(zone, x, y) === null) p(`height at ${x},${y} is not a digit`);
    }
  }
  for (const [key, def] of Object.entries(legend)) {
    if (key.length !== 1) p(`legend key "${key}" must be one character`);
    if (!used.has(key)) p(`legend key "${key}" is never used`);
    if (!(TERRAIN_KINDS as readonly string[]).includes(def.terrain)) p(`legend "${key}" has unknown terrain ${def.terrain}`);
    if (def.terrain === 'void' && def.walkable) p(`legend "${key}": void cannot be walkable`);
  }
  if (problems.length > 0) return problems;

  // Walkable neighbours must always be mutually traversable (no invisible walls).
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      for (const dir of ['e', 's'] as const) {
        const nx = x + DIRECTION_DELTAS[dir].dx;
        const ny = y + DIRECTION_DELTAS[dir].dy;
        const a = tileAt(zone, x, y);
        const b = tileAt(zone, nx, ny);
        if (!a?.walkable || !b?.walkable) continue;
        const rise = Math.abs((heightAt(zone, x, y) ?? 0) - (heightAt(zone, nx, ny) ?? 0));
        if (rise > maxRiseBetween(a, b)) p(`height step ${rise} between ${x},${y} and ${nx},${ny} is not walkable`);
      }
    }
  }

  const { spawn } = zone;
  if (!isWalkable(zone, spawn.x, spawn.y)) p(`spawn ${spawn.x},${spawn.y} is not walkable`);
  if (exitAt(zone, spawn.x, spawn.y)) p(`spawn ${spawn.x},${spawn.y} is on an exit`);
  const reach = reachableTiles(zone, spawn);

  zone.exits.forEach((exit, i) => {
    if (exit.tiles.length === 0) p(`exit ${i} has no tiles`);
    if (exit.to === zone.id) p(`exit ${i} leads back into ${zone.id}`);
    if (!FACINGS.includes(exit.facing)) p(`exit ${i} has unknown facing ${exit.facing}`);
    for (const t of exit.tiles) {
      if (!isWalkable(zone, t.x, t.y)) p(`exit ${i} tile ${t.x},${t.y} is not walkable`);
      else if (!reach[t.y * width + t.x]) p(`exit ${i} tile ${t.x},${t.y} is unreachable from spawn`);
    }
  });

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (isWalkable(zone, x, y) && !reach[y * width + x]) p(`walkable tile ${x},${y} is unreachable from spawn`);
    }
  }

  const ids = new Set<string>();
  for (const obj of zone.interactables) {
    if (ids.has(obj.id)) p(`interactable ${obj.id} is listed twice`);
    ids.add(obj.id);
    if (!inBounds(zone, obj.at.x, obj.at.y)) p(`interactable ${obj.id} is out of bounds`);
    else if (!reachableNear(zone, reach, obj.at)) p(`interactable ${obj.id} cannot be reached from spawn`);
    if (obj.kind === 'activity' && !obj.activity) p(`interactable ${obj.id} is an activity without one`);
  }
  for (const prop of zone.props) {
    if (!inBounds(zone, prop.at.x, prop.at.y)) p(`prop ${prop.prop} at ${prop.at.x},${prop.at.y} is out of bounds`);
  }
  return problems;
}

/**
 * Exit symmetry across zones: every exit lands on walkable, non-exit ground
 * within two steps of an exit leading back. Targets not in `zones` are
 * problems unless `isPending(target)` (an unauthored zone, docs/07 §14.2).
 */
export function validateZoneLinks(zones: readonly ZoneDef[], isPending: (id: ZoneId) => boolean = () => false): string[] {
  const problems: string[] = [];
  const byId = new Map(zones.map((z) => [z.id, z]));
  for (const zone of zones) {
    zone.exits.forEach((exit, i) => {
      const where = `${zone.id} exit ${i} → ${exit.to}`;
      const target = byId.get(exit.to);
      if (!target) {
        if (!isPending(exit.to)) problems.push(`${where}: unknown zone`);
        return;
      }
      const { arrive } = exit;
      if (!isWalkable(target, arrive.x, arrive.y)) problems.push(`${where}: arrival ${arrive.x},${arrive.y} is not walkable`);
      if (exitAt(target, arrive.x, arrive.y)) problems.push(`${where}: arrival ${arrive.x},${arrive.y} is itself an exit`);
      const back = target.exits.filter((e) => e.to === zone.id);
      if (back.length === 0) problems.push(`${where}: no exit leads back`);
      else if (!back.some((e) => e.tiles.some((t) => Math.abs(t.x - arrive.x) + Math.abs(t.y - arrive.y) <= 2)))
        problems.push(`${where}: arrival is not beside the way back`);
    });
  }
  return problems;
}

// ── Movement ─────────────────────────────────────────────────────────────────
export type StepOutcome =
  | { readonly kind: 'moved'; readonly location: Location }
  /** The player turns to face `dir` but stays put. */
  | { readonly kind: 'blocked'; readonly location: Location; readonly reason: string }
  | { readonly kind: 'exited'; readonly location: Location; readonly from: ZoneId };

/**
 * One free-roam step (pure). Updates facing, refuses walls, water, cliffs and
 * map edges, climbs stairs, and crosses zone exits. Never advances time.
 */
export function tryStep(run: RunSaveState, dir: Facing, content: ContentDB): StepOutcome {
  const here = run.world.location;
  const facing: Facing = FACINGS.includes(dir) ? dir : here.facing;
  const turned: Location = { zone: here.zone, tile: { ...here.tile }, facing };
  const zone = content.zones.find(here.zone);
  if (!zone) return { kind: 'blocked', location: turned, reason: `unknown zone ${here.zone}` };
  if (!FACINGS.includes(dir)) return { kind: 'blocked', location: turned, reason: 'unknown direction' };
  const to = { x: here.tile.x + DIRECTION_DELTAS[dir].dx, y: here.tile.y + DIRECTION_DELTAS[dir].dy };
  if (!inBounds(zone, to.x, to.y)) return { kind: 'blocked', location: turned, reason: 'the edge of the zone' };
  if (!isWalkable(zone, to.x, to.y)) {
    const terrain = tileAt(zone, to.x, to.y)?.terrain ?? 'void';
    return { kind: 'blocked', location: turned, reason: `blocked by ${terrain.replace('_', ' ')}` };
  }
  if (!canTraverse(zone, here.tile, to)) return { kind: 'blocked', location: turned, reason: 'too steep to climb' };
  const exit = exitAt(zone, to.x, to.y);
  if (exit) {
    if (!content.zones.find(exit.to)) return { kind: 'blocked', location: turned, reason: `the way to ${exit.to} is closed` };
    return { kind: 'exited', from: zone.id, location: { zone: exit.to, tile: { ...exit.arrive }, facing: exit.facing } };
  }
  return { kind: 'moved', location: { zone: zone.id, tile: to, facing } };
}

// ── Examining (docs/03 §3.1, docs/02 §7) ─────────────────────────────────────
const ACTIVITY_LABEL: Readonly<Record<string, string>> = {
  cultivate: 'Cultivate',
  refine_pill: 'Refine pills',
  study_scripture: 'Study scripture',
  sect_chore: 'Do chores',
  expedition: 'Set out',
  formal_spar: 'Spar',
  rest: 'Rest',
  treatment: 'Seek treatment',
  stakeout: 'Keep watch',
};

/** True when using the interactable commits a time slot (the ⧗ seal). */
export function consumesSlot(obj: InteractableDef): boolean {
  return obj.kind === 'activity';
}

/** The readable line an examine shows (public text only, never scrutiny results). */
export function examineLabel(obj: InteractableDef): string {
  if (obj.examineText) return obj.examineText;
  switch (obj.kind) {
    case 'activity':
      return `${ACTIVITY_LABEL[obj.activity ?? ''] ?? 'Act'} here: it costs a slot.`;
    case 'container':
      return 'It is shut.';
    case 'stall':
      return 'Wares under a cloth.';
    case 'qiyu_spot':
      return 'Something about this place lingers.';
    case 'examine':
      return obj.name;
  }
}

/** Slot-scoped dedupe key recorded in `world.slotKeys` on the first examine. */
export function examineKey(id: InteractableId): string {
  return `examine:${id}`;
}

export type ExamineOutcome =
  | {
      readonly ok: true;
      readonly interactable: InteractableDef;
      readonly text: string;
      readonly available: boolean;
      readonly consumesSlot: boolean;
      /** False when the key was already recorded this slot. */
      readonly firstThisSlot: boolean;
    }
  | { readonly ok: false; readonly reason: string };

/** Find an interactable by id across all zones. */
export function findInteractable(content: ContentDB, id: InteractableId): { zone: ZoneDef; obj: InteractableDef } | null {
  for (const zone of content.zones.all) {
    const obj = zone.interactables.find((o) => o.id === id);
    if (obj) return { zone, obj };
  }
  return null;
}

/** Examine an interactable within reach (pure; never advances time). */
export function examineInteractable(run: RunSaveState, id: InteractableId, content: ContentDB): ExamineOutcome {
  const found = findInteractable(content, id);
  if (!found) return { ok: false, reason: 'there is nothing like that here' };
  const { zone, obj } = found;
  const loc = run.world.location;
  if (zone.id !== loc.zone) return { ok: false, reason: `the ${obj.name} is not in this place` };
  if (chebyshev(loc.tile, obj.at) > EXAMINE_REACH) return { ok: false, reason: `the ${obj.name} is too far away` };
  const available = obj.available ? evaluateCondition(run, obj.available, content) : true;
  return {
    ok: true,
    interactable: obj,
    text: examineLabel(obj),
    available,
    consumesSlot: consumesSlot(obj),
    firstThisSlot: !run.world.slotKeys.includes(examineKey(id)),
  };
}
