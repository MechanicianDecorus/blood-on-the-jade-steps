/**
 * @module engine/assets/sprites/paperDoll
 * The paper-doll toolkit for text-authored pixel art (docs/02 §6 and §8.2).
 * Named characters share a few base drawings: this module pads frames, derives
 * the back three-quarter views from the front ones, recolours a body by
 * palette swap, and stamps accessory layers (hats, beards, brooms) over a base.
 * Everything here is pure string work: no DOM, no randomness.
 */
import type { Hex, PixelArtDef, PixelFrame } from '../schema.ts';

export type Rows = readonly string[];
type Frames = Readonly<Record<string, readonly PixelFrame[]>>;

export const SPRITE_WIDTH = 16;
export const SPRITE_HEIGHT = 24;
/**
 * Character canvases are 32 px wide since M3: the 16-px body box sits at
 * column BODY_X, leaving room for blades, lunges and back swings in battle.
 */
export const CHARACTER_WIDTH = 32;
export const BODY_X = 8;
/** Layer cell that clears the base pixel to transparent ('.' leaves it alone). */
export const ERASE = '_';

/**
 * Pads a frame with transparent rows at the BOTTOM up to `height`, so authors
 * can leave off the empty row below the feet. Rows are never trimmed: a frame
 * that is too tall stays too tall, and `validatePixelArt` reports it.
 */
export function frame(rows: Rows, height = SPRITE_HEIGHT, width = SPRITE_WIDTH): PixelFrame {
  const out = [...rows];
  while (out.length < height) out.push('.'.repeat(width));
  return out;
}

/** Pads every row with `left` and `right` transparent columns. */
export function widen(f: PixelFrame, left = BODY_X, right = CHARACTER_WIDTH - SPRITE_WIDTH - BODY_X): PixelFrame {
  return f.map((row) => `${'.'.repeat(left)}${row}${'.'.repeat(right)}`);
}

/** Mirrors a frame left↔right. */
export function mirror(f: PixelFrame): PixelFrame {
  return f.map((row) => [...row].reverse().join(''));
}

/** Replaces palette keys cell by cell; keys absent from `map` are kept. */
export function remap(f: PixelFrame, map: Readonly<Record<string, string>>): PixelFrame {
  return f.map((row) => [...row].map((ch) => map[ch] ?? ch).join(''));
}

/** Every base body paints its crossed inner collar with this key. */
const COLLAR_KEY = 'w';
/** Key mapping used to turn a face into the back of a head. */
const HEAD_TO_BACK: Readonly<Record<string, string>> = { s: 'h', S: 'h', e: 'h' };
/** Key mapping for the torso seen from behind: the crossed collar is hidden. */
const BODY_TO_BACK: Readonly<Record<string, string>> = { w: 'r' };

/**
 * Derives the back three-quarter view from a front three-quarter frame. The
 * frame is mirrored (the figure now turns away, toward screen-right). Rows
 * above the collar line lose their face to hair, plus any face-only keys in
 * `hide` (beards, masks). Rows from the collar down hide the crossed collar.
 * Hands at the cuffs stay visible, as they are from behind.
 */
export function backView(f: PixelFrame, hide: Readonly<Record<string, string>> = {}): PixelFrame {
  const m = mirror(f);
  const collar = m.findIndex((row) => row.includes(COLLAR_KEY));
  const split = collar < 0 ? m.length : collar;
  return [...remap(m.slice(0, split), { ...HEAD_TO_BACK, ...hide }), ...remap(m.slice(split), BODY_TO_BACK)];
}

/** Back views derived from front ones (docs/02 §3.2): `idle_n` from `idle`, `walk_n` from `walk`. */
export const BACK_OF: Readonly<Record<string, string>> = { idle_n: 'idle', walk_n: 'walk' };

/** Adds the derived back views for every front animation that has one. */
export function withBackViews(front: Frames, hide: Readonly<Record<string, string>> = {}): Frames {
  const out: Record<string, readonly PixelFrame[]> = { ...front };
  for (const [back, src] of Object.entries(BACK_OF)) {
    const frames = front[src];
    if (frames) out[back] = frames.map((f) => backView(f, hide));
  }
  return out;
}

/**
 * Stamps `layer` over `base` with its top-left at (x, y). Transparent '.'
 * cells leave the base visible, `ERASE` cells clear it, and cells outside
 * the frame are clipped.
 */
export function overlay(base: PixelFrame, layer: Rows, x = 0, y = 0): PixelFrame {
  return base.map((row, ry) => {
    const lr = layer[ry - y];
    if (lr === undefined) return row;
    const cells = [...row];
    for (let lx = 0; lx < lr.length; lx++) {
      const ch = lr[lx];
      const cx = x + lx;
      if (ch === undefined || ch === '.' || cx < 0 || cx >= cells.length) continue;
      cells[cx] = ch === ERASE ? '.' : ch;
    }
    return cells.join('');
  });
}

export interface DollLayer {
  readonly rows: Rows;
  readonly x: number;
  readonly y: number;
  /** 'head' (default) rides the breathing and walking bob; 'feet' stays planted. */
  readonly follow?: 'head' | 'feet';
  /** Only stamp on these animations (default: all). */
  readonly anims?: readonly string[];
  /** Only stamp on these frame indices of each animation (default: all). */
  readonly frames?: readonly number[];
}

export interface DollVariant {
  readonly id: PixelArtDef['id'];
  /** Colour overrides for existing keys, and colours for new layer keys. */
  readonly palette?: Readonly<Record<string, Hex>>;
  /** Key swaps applied before the layers (for example robe 'r' → 'v'). */
  readonly remap?: Readonly<Record<string, string>>;
  /** Accessory layers stamped over the front frames, in order. */
  readonly layers?: readonly DollLayer[];
  /** Keep only these front animations (silhouette NPCs need no walk cycle). */
  readonly anims?: readonly string[];
  /** Use this animation's frames as `idle` (a figure who only ever sits). */
  readonly idleFrom?: string;
  /** Extra animations copied from others after layering, e.g. `{ ready: 'stance_sword' }`. */
  readonly alias?: Readonly<Record<string, string>>;
  /** Face-only keys hidden in the derived back views (beard → hair). */
  readonly hideBack?: Readonly<Record<string, string>>;
  /** Derive back views (default true). */
  readonly backViews?: boolean;
  readonly fps?: number;
}

/** Row of the first opaque pixel: how far a frame's head has bobbed down. */
function topRow(f: PixelFrame): number {
  const i = f.findIndex((row) => /[^.]/.test(row));
  return i < 0 ? 0 : i;
}

/** The head's locator: the first jade-pin pixel ('p'), present in every front view. */
const HEAD_MARK = 'p';

function mark(f: PixelFrame): { x: number; y: number } | null {
  for (let y = 0; y < f.length; y++) {
    const x = f[y]?.indexOf(HEAD_MARK) ?? -1;
    if (x >= 0) return { x, y };
  }
  return null;
}

/**
 * How far a frame's head sits from the base idle's: by the hairpin when both
 * frames show it (combat poses lean and sink), else by the top row (bob only).
 */
function headOffset(f: PixelFrame, base: PixelFrame): { dx: number; dy: number } {
  const a = mark(f);
  const b = mark(base);
  if (a && b) return { dx: a.x - b.x, dy: a.y - b.y };
  return { dx: 0, dy: topRow(f) - topRow(base) };
}

/**
 * Builds a named character from a base body: stamp layers on the front
 * animations, derive the back views, then recolour everything (so the back
 * views' hidden collar takes the variant's robe colour too). Head layers
 * follow the frame's head: each is shifted by how far the head has moved from
 * the base idle's (see `headOffset`).
 */
export function variant(base: PixelArtDef, v: DollVariant): PixelArtDef {
  const baseIdle = base.frames['idle']?.[0] ?? [];
  const front: Record<string, readonly PixelFrame[]> = {};
  for (const [anim, frames] of Object.entries(base.frames)) {
    if (anim in BACK_OF) continue;
    if (v.anims && !v.anims.includes(anim) && !Object.values(v.alias ?? {}).includes(anim)) continue;
    front[anim] = frames.map((f, i) => {
      let out = f;
      const head = headOffset(f, baseIdle);
      for (const layer of v.layers ?? []) {
        if (layer.anims && !layer.anims.includes(anim)) continue;
        if (layer.frames && !layer.frames.includes(i)) continue;
        const shift = layer.follow === 'feet' ? { dx: 0, dy: 0 } : head;
        out = overlay(out, layer.rows, layer.x + shift.dx, layer.y + shift.dy);
      }
      return out;
    });
  }
  for (const [name, src] of Object.entries(v.alias ?? {})) {
    const frames = front[src];
    if (frames) front[name] = frames;
  }
  if (v.anims) for (const anim of Object.keys(front)) if (!v.anims.includes(anim)) delete front[anim];
  if (v.idleFrom) {
    const src = front[v.idleFrom];
    if (src) front['idle'] = src;
  }
  const all = v.backViews === false ? front : withBackViews(front, v.hideBack);
  const swap = v.remap;
  return {
    ...base,
    id: v.id,
    palette: { ...base.palette, ...v.palette },
    frames: swap ? Object.fromEntries(Object.entries(all).map(([a, fs]) => [a, fs.map((f) => remap(f, swap))])) : all,
    fps: v.fps ?? base.fps,
  };
}
