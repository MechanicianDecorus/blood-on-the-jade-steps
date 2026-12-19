/**
 * A bot's feet (docs/08 M6 gate): the shortest walk, by `step` commands, from
 * where the disciple stands to within reach of a tile, across zone exits.
 * Breadth-first over `tryStep` (the reducer's own movement rules); every path
 * found is memoised node by node, so a fleet of a thousand months walks the
 * same few routes almost for free. Reads only static content and the
 * disciple's own location.
 */
import { chebyshev, tryStep } from '../../src/core/index.ts';
import type { ContentDB, Facing, RunSaveState, TilePos, ZoneId } from '../../src/core/index.ts';
import { FACINGS } from '../../src/core/schema/index.ts';

type Location = RunSaveState['world']['location'];
/** Longest walk a bot will plan (tiles): further than any two posts in the sect. */
const MAX_NODES = 20_000;

const memo = new Map<string, Facing | 'here' | 'none'>();
const key = (zone: ZoneId, t: TilePos, goal: string): string => `${zone}|${t.x},${t.y}|${goal}`;

/** The next step toward `zone`/`at` (within `reach`), 'here' on arrival, null when unreachable. */
export function stepToward(content: ContentDB, from: Location, zone: ZoneId, at: TilePos, reach: number): Facing | 'here' | null {
  const goal = `${zone}|${at.x},${at.y}|${reach}`;
  const arrived = (z: ZoneId, t: TilePos): boolean => z === zone && chebyshev(t, at) <= reach && (t.x !== at.x || t.y !== at.y);
  if (arrived(from.zone, from.tile)) return 'here';
  const cached = memo.get(key(from.zone, from.tile, goal));
  if (cached !== undefined) return cached === 'none' ? null : cached;

  const startKey = `${from.zone}|${from.tile.x},${from.tile.y}`;
  const prev = new Map<string, { from: string; dir: Facing; loc: Location }>();
  const queue: Location[] = [from];
  const seen = new Set([startKey]);
  let found: string | null = null;
  for (let i = 0; i < queue.length && i < MAX_NODES && found === null; i++) {
    const here = queue[i]!;
    const hereKey = `${here.zone}|${here.tile.x},${here.tile.y}`;
    for (const dir of FACINGS) {
      const out = tryStep({ world: { location: here } } as RunSaveState, dir, content);
      if (out.kind === 'blocked') continue;
      const loc = out.location;
      const k = `${loc.zone}|${loc.tile.x},${loc.tile.y}`;
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, { from: hereKey, dir, loc });
      if (arrived(loc.zone, loc.tile)) {
        found = k;
        break;
      }
      queue.push(loc);
    }
  }
  if (found === null) {
    memo.set(key(from.zone, from.tile, goal), 'none');
    return null;
  }
  // Walk the path back, remembering the next step from every tile on it.
  let first: Facing = 'n';
  for (let k = found; k !== startKey; ) {
    const link = prev.get(k)!;
    const [z, xy] = link.from.split('|') as [ZoneId, string];
    const [x, y] = xy.split(',').map(Number) as [number, number];
    memo.set(key(z, { x, y }, goal), link.dir);
    first = link.dir;
    k = link.from;
  }
  return first;
}

/** The whole remaining walk toward `zone`/`at` as directions (empty on arrival, null when unreachable). */
export function pathToward(content: ContentDB, from: Location, zone: ZoneId, at: TilePos, reach: number): Facing[] | null {
  const dirs: Facing[] = [];
  let here: Location = from;
  for (let i = 0; i < MAX_NODES; i++) {
    const dir = stepToward(content, here, zone, at, reach);
    if (dir === null) return null;
    if (dir === 'here') return dirs;
    dirs.push(dir);
    const out = tryStep({ world: { location: here } } as RunSaveState, dir, content);
    if (out.kind === 'blocked') return null;
    here = out.location;
  }
  return null;
}
