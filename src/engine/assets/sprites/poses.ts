/**
 * @module engine/assets/sprites/poses
 * Pose composition for battle sprites (docs/02 §6, §8.2). A pose is a stack
 * of parts over a body: a skirt or legs block drawn bottom-aligned (so the
 * feet stay planted when the body sinks), the armless torso and head (moved
 * together by `sink` rows and `dx` columns), then the front arm and any
 * weapon or effect layers. Pure string work over `overlay`.
 */
import type { PixelFrame } from '../schema.ts';
import { overlay, remap, type Rows } from './paperDoll.ts';

export interface Part {
  readonly rows: Rows;
  /** Frame column and row of the part's top-left at sink 0, dx 0. */
  readonly x: number;
  readonly y: number;
  /** Planted parts ignore the upper body's sink and lean (a blade tip in the ground). */
  readonly fixed?: boolean;
  /** A weapon part: dropped for bare-handed kits, its tip cells ('z') dropped for short blades. */
  readonly weapon?: boolean;
}

export interface Pose {
  /** Rows the head, torso and arm drop (crouch, breath, kneel). */
  readonly sink: number;
  /** Columns the upper body leans (+ = back, away from the foe). */
  readonly dx?: number;
  /** The lower body, drawn bottom-aligned: a sunk pose uses only its lower rows. */
  readonly skirt: Rows;
  readonly arm: readonly Part[];
  /** Drawn before the body: blades held behind it. */
  readonly behind?: readonly Part[];
  /** Drawn after the arm: blades, glows, smears. */
  readonly front?: readonly Part[];
  /** Eyes squeezed shut (hurt, stagger). */
  readonly wince?: boolean;
}

export interface Body {
  readonly width: number;
  readonly height: number;
  /** Head rows and the frame column / row of their top-left. */
  readonly head: Rows;
  readonly torso: Rows;
  readonly x: number;
  readonly torsoY: number;
  /** First row of the skirt block when unsunk. */
  readonly skirtY: number;
}

/** sword: as drawn · dagger: blade tips dropped · bare: weapon parts dropped. */
export type WeaponKit = 'sword' | 'dagger' | 'bare';

function blank(b: Body): PixelFrame {
  return Array.from({ length: b.height }, () => '.'.repeat(b.width));
}

function stamp(f: PixelFrame, part: Part, sink: number, dx: number, kit: WeaponKit): PixelFrame {
  if (part.weapon && kit === 'bare') return f;
  const rows = part.weapon && kit === 'dagger' ? remap(part.rows, { z: '.' }) : part.rows;
  return part.fixed ? overlay(f, rows, part.x, part.y) : overlay(f, rows, part.x + dx, part.y + sink);
}

export function composePose(b: Body, p: Pose, kit: WeaponKit = 'sword'): PixelFrame {
  const dx = p.dx ?? 0;
  let f = blank(b);
  for (const part of p.behind ?? []) f = stamp(f, part, p.sink, dx, kit);
  f = overlay(f, p.skirt.slice(p.sink), 0, b.skirtY + p.sink);
  f = overlay(f, b.torso, b.x + dx, b.torsoY + p.sink);
  f = overlay(f, p.wince ? remap(b.head, { e: 'S' }) : b.head, b.x + dx, p.sink);
  for (const part of p.arm) f = stamp(f, part, p.sink, dx, kit);
  for (const part of p.front ?? []) f = stamp(f, part, p.sink, dx, kit);
  return f;
}

/** Composes every pose of every animation. */
export function composeAnims(b: Body, poses: Readonly<Record<string, readonly Pose[]>>, kit: WeaponKit = 'sword'): Record<string, PixelFrame[]> {
  return Object.fromEntries(Object.entries(poses).map(([anim, list]) => [anim, list.map((p) => composePose(b, p, kit))]));
}
