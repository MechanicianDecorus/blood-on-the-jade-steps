/**
 * @module core/minigames/meridian/generate
 * The acupoint graph of one Small Heavenly Circuit (docs/04 §5.1), built from
 * the session seed so that EVERY puzzle is solvable:
 *
 *   1. pick `nodes` anchors of BODY_ANCHORS (node 0 is always the dantian);
 *   2. pick `blockages` of them; for a `clear`, label them with the targets;
 *   3. plant the solution: dantian → blockages (+ extra waypoints, so a cycle
 *      has at least three channels) sorted by angle around the dantian → back.
 *      A star-shaped loop never crosses itself, and every planted channel runs
 *      along a meridian that is not fractured;
 *   4. add distractor channels (nearest neighbours, then chords). A channel
 *      along a fractured meridian is impassable; along a strained one fragile;
 *      `fragileEdges` more are made fragile at random.
 *
 * The planted cycle uses each channel once and fits `moveLimit`, so it is
 * always a legal route (tests/core/minigames/meridian.property.test.ts).
 */
import { Rng } from '../../rng/prng.ts';
import type { Meridian, MeridianCirculationParams, MeridianMap, RngState } from '../../schema/index.ts';
import { ARM_MERIDIANS, LEG_MERIDIANS, MERIDIANS } from '../../schema/index.ts';

export interface BodyAnchor {
  readonly name: string;
  /** Diagram position, 0..100 on both axes (y down). */
  readonly x: number;
  readonly y: number;
  readonly meridians: readonly Meridian[];
}

const TORSO: readonly Meridian[] = ['heart', 'pericardium', 'stomach', 'spleen', 'kidney', 'liver'];
const ARM = ARM_MERIDIANS;
const LEG = LEG_MERIDIANS;

/** Node 0 is the dantian; the rest are drawn from these anchors. */
export const BODY_ANCHORS: readonly BodyAnchor[] = [
  { name: 'Dantian', x: 50, y: 60, meridians: ['kidney', 'spleen', 'liver'] },
  { name: 'Hundred Meetings', x: 50, y: 6, meridians: ['bladder', 'gallbladder', 'triple_burner'] },
  { name: 'Celestial Chimney', x: 50, y: 22, meridians: ['lung', 'stomach', 'kidney'] },
  { name: 'Chest Centre', x: 50, y: 34, meridians: ['pericardium', 'heart', 'lung'] },
  { name: 'Middle Cavity', x: 50, y: 46, meridians: TORSO },
  { name: 'Left Shoulder Well', x: 33, y: 26, meridians: ['large_intestine', 'small_intestine', 'triple_burner'] },
  { name: 'Right Shoulder Well', x: 67, y: 26, meridians: ['large_intestine', 'small_intestine', 'triple_burner'] },
  { name: 'Left Crooked Pond', x: 25, y: 41, meridians: ['large_intestine', 'lung', 'pericardium'] },
  { name: 'Right Crooked Pond', x: 75, y: 41, meridians: ['large_intestine', 'lung', 'pericardium'] },
  { name: 'Left Inner Pass', x: 19, y: 54, meridians: ['pericardium', 'heart', 'triple_burner'] },
  { name: 'Right Inner Pass', x: 81, y: 54, meridians: ['pericardium', 'heart', 'triple_burner'] },
  { name: 'Left Palace of Toil', x: 15, y: 64, meridians: ARM },
  { name: 'Right Palace of Toil', x: 85, y: 64, meridians: ARM },
  { name: 'Left Gate of Hope', x: 37, y: 45, meridians: ['liver', 'gallbladder', 'spleen'] },
  { name: 'Right Gate of Hope', x: 63, y: 45, meridians: ['liver', 'gallbladder', 'spleen'] },
  { name: 'Left Jumping Circle', x: 39, y: 67, meridians: ['gallbladder', 'bladder', 'stomach'] },
  { name: 'Right Jumping Circle', x: 61, y: 67, meridians: ['gallbladder', 'bladder', 'stomach'] },
  { name: 'Left Leg Three Miles', x: 40, y: 81, meridians: ['stomach', 'spleen', 'gallbladder'] },
  { name: 'Right Leg Three Miles', x: 60, y: 81, meridians: ['stomach', 'spleen', 'gallbladder'] },
  { name: 'Left Bubbling Spring', x: 39, y: 94, meridians: LEG },
  { name: 'Right Bubbling Spring', x: 61, y: 94, meridians: LEG },
  { name: 'Gate of Life', x: 50, y: 72, meridians: ['kidney', 'bladder', 'liver'] },
];

export const MAX_NODES = BODY_ANCHORS.length;

export interface MeridianNode {
  readonly anchor: number;
  readonly x: number;
  readonly y: number;
  readonly blockage: boolean;
}

export interface MeridianEdge {
  readonly a: number;
  readonly b: number;
  readonly meridian: Meridian;
  readonly impassable: boolean;
  readonly fragile: boolean;
}

export interface MeridianPuzzle {
  readonly nodes: readonly MeridianNode[];
  readonly edges: readonly MeridianEdge[];
  /** The planted solution (node indices, 0 … 0). Hidden from the player. */
  readonly planted: readonly number[];
  readonly moveLimit: number;
  readonly capacity: number;
}

const dist2 = (p: { x: number; y: number }, q: { x: number; y: number }): number => (p.x - q.x) ** 2 + (p.y - q.y) ** 2;

/** Integer pseudo-angle around (cx, cy): monotone in the true angle, no trigonometry. */
function pseudoAngle(dx: number, dy: number): number {
  const p = dx === 0 && dy === 0 ? 0 : dx / (Math.abs(dx) + Math.abs(dy));
  return dy < 0 ? 3 - p : 1 + p; // 0..4 counter-clockwise from +x (y down → clockwise on screen)
}

export function edgeIndex(edges: readonly MeridianEdge[], a: number, b: number): number {
  return edges.findIndex((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
}

export function generateMeridianPuzzle(
  params: MeridianCirculationParams,
  seed: RngState,
  meridians: MeridianMap,
  targets: readonly Meridian[],
): MeridianPuzzle {
  const rng = Rng.fromState(seed).fork('meridian');
  const nodeCount = Math.max(4, Math.min(MAX_NODES, Math.round(params.nodes)));
  const moveLimit = Math.max(3, Math.round(params.moveLimit));
  const capacity = Math.max(1, Math.round(params.edgeCapacity));
  const anchors = [0, ...rng.shuffle(BODY_ANCHORS.map((_, i) => i).slice(1)).slice(0, nodeCount - 1)];
  const blockageCount = Math.max(1, Math.min(nodeCount - 1, Math.round(params.blockages), moveLimit - 1));
  const others = rng.shuffle(anchors.slice(1).map((_, i) => i + 1));
  const blockages = others.slice(0, blockageCount);
  // Waypoints so the loop has ≥ 3 channels, plus a few more when moves allow.
  const minExtra = Math.max(0, 2 - blockageCount);
  const roomy = Math.max(0, moveLimit - blockageCount - 1 - Math.ceil(moveLimit / 4));
  const extraCount = Math.min(others.length - blockageCount, Math.max(minExtra, Math.min(roomy, Math.floor(nodeCount / 5))));
  const loop = [...blockages, ...others.slice(blockageCount, blockageCount + extraCount)];

  const nodes: MeridianNode[] = anchors.map((anchor, i) => {
    const a = BODY_ANCHORS[anchor] as BodyAnchor;
    return { anchor, x: a.x, y: a.y, blockage: blockages.includes(i) };
  });
  const centre = nodes[0] as MeridianNode;
  loop.sort((i, j) => {
    const p = nodes[i] as MeridianNode;
    const q = nodes[j] as MeridianNode;
    return pseudoAngle(p.x - centre.x, p.y - centre.y) - pseudoAngle(q.x - centre.x, q.y - centre.y) || i - j;
  });
  const planted = [0, ...loop, 0];

  const fractured = new Set(MERIDIANS.filter((m) => meridians[m] === 'fractured'));
  const strained = new Set(MERIDIANS.filter((m) => meridians[m] === 'strained'));
  const passable = MERIDIANS.filter((m) => !fractured.has(m));
  const labelFor = (a: number, b: number, mustPass: boolean, preferred: readonly Meridian[]): Meridian => {
    const na = BODY_ANCHORS[(nodes[a] as MeridianNode).anchor] as BodyAnchor;
    const nb = BODY_ANCHORS[(nodes[b] as MeridianNode).anchor] as BodyAnchor;
    const shared = na.meridians.filter((m) => nb.meridians.includes(m));
    let pool: readonly Meridian[] = preferred.length > 0 ? preferred : shared.length > 0 ? shared : [...na.meridians, ...nb.meridians];
    if (mustPass) {
      pool = pool.filter((m) => !fractured.has(m));
      if (pool.length === 0) pool = passable.length > 0 ? passable : MERIDIANS;
    }
    return rng.pick(pool);
  };

  const edges: MeridianEdge[] = [];
  const add = (a: number, b: number, planted: boolean, preferred: readonly Meridian[] = []): void => {
    if (a === b || edgeIndex(edges, a, b) >= 0) return;
    const meridian = labelFor(a, b, planted, preferred);
    const impassable = !planted && fractured.has(meridian);
    edges.push({ a, b, meridian, impassable, fragile: !impassable && strained.has(meridian) });
  };
  const targetPool = targets.filter((m) => !fractured.has(m));
  for (let i = 0; i + 1 < planted.length; i++) {
    const a = planted[i] as number;
    const b = planted[i + 1] as number;
    const intoBlockage = (nodes[b] as MeridianNode).blockage ? targetPool : [];
    add(a, b, true, intoBlockage);
  }
  // Distractors: two nearest neighbours of every node, then a few chords.
  nodes.forEach((n, i) => {
    const near = nodes
      .map((m, j) => ({ j, d: dist2(n, m) }))
      .filter((x) => x.j !== i)
      .sort((p, q) => p.d - q.d || p.j - q.j)
      .slice(0, 2);
    for (const x of near) add(i, x.j, false);
  });
  const chords = Math.floor(nodeCount / 4);
  for (let k = 0; k < chords; k++) add(rng.int(0, nodeCount - 1), rng.int(0, nodeCount - 1), false);

  // Extra fragile channels (never impassable ones).
  const candidates = rng.shuffle(edges.map((_, i) => i).filter((i) => !(edges[i] as MeridianEdge).impassable && !(edges[i] as MeridianEdge).fragile));
  for (const i of candidates.slice(0, Math.max(0, Math.round(params.fragileEdges)))) edges[i] = { ...(edges[i] as MeridianEdge), fragile: true };

  return { nodes, edges, planted, moveLimit: Math.max(moveLimit, planted.length - 1), capacity };
}

/** Times a channel may carry the circuit (a fragile one cracks on its second pass). */
export function edgeCapacity(edge: MeridianEdge, capacity: number): number {
  if (edge.impassable) return 0;
  return edge.fragile ? Math.max(2, capacity) : capacity;
}
