/**
 * @module core/world/zoneValidate
 * Map legality (docs/03 §7, docs/02 §3.1), split from core/world/zones.ts:
 * `validateZone` checks one zone (equal rows, known legend keys, digit
 * heights, traversable walkable neighbours, spawn/exits/interactables
 * reachable by BFS); `validateZoneLinks` proves exits are bidirectional and
 * land beside the way back. Content validation and tests/data call both.
 */
import type { TilePos, ZoneDef, ZoneId } from '../schema/index.ts';
import { FACINGS } from '../schema/index.ts';
import {
  DIRECTION_DELTAS,
  EXAMINE_REACH,
  TERRAIN_KINDS,
  exitAt,
  heightAt,
  inBounds,
  isWalkable,
  maxRiseBetween,
  reachableTiles,
  tileAt,
} from './zones.ts';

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
