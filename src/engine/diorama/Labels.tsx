/**
 * @module engine/diorama/Labels
 * Diegetic ink labels (docs/02 §7). Each interactable gets a small DOM tag in a
 * container the UI owns; every frame it is moved to its projected anchor.
 * A tag shows when the player is within two tiles (faint) or the pointer is
 * near it (full); slot-consuming spots carry a ⧗ seal. Clicking a tag asks to
 * examine it. The engine may not import react-dom, so the tags are plain DOM.
 *
 * NPC tags (M5) add the `doing` line on hover, and an NPC with something worth
 * overhearing wears a pixel-art ear glyph (not an emoji) whose ink ripple
 * pulses whenever it is on screen, near or not (docs/02 §7).
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { TilePos } from '../../core/schema/primitives.ts';

export interface LabelSpec {
  readonly id: string;
  readonly name: string;
  readonly tile: TilePos;
  /** World anchor (above the prop). */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Using it costs a time slot (⧗). */
  readonly seal: boolean;
  /** A second line shown on hover (an NPC's `doing`). */
  readonly detail?: string;
  /** Show the eavesdrop ear glyph with its ripple. */
  readonly ear?: boolean;
}

/** The ear glyph, 7×9 pixel art on a dark disc: o ink, P parchment, p shadow (the inner curl). */
const EAR: readonly string[] = ['.oooo..', 'oPPPPo.', 'oPppPPo', 'oPo.pPo', 'ooPo.Po', '.oPPpPo', '..oPPo.', '.oPPo..', '.ooo...'];
const EAR_FILL: Readonly<Record<string, string>> = { o: '#1b1a22', P: '#efe6cf', p: '#b9a37a' };
const EAR_PX = 2;
const RIPPLE_SECONDS = 1.6;

function earGlyph(): { root: HTMLDivElement; ring: HTMLDivElement } {
  const root = document.createElement('div');
  Object.assign(root.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    width: `${7 * EAR_PX}px`,
    height: `${9 * EAR_PX}px`,
    pointerEvents: 'none',
    transition: 'opacity 140ms ease',
  } satisfies Partial<CSSStyleDeclaration>);
  root.dataset['ear'] = '1';
  const ring = document.createElement('div');
  Object.assign(ring.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '26px',
    height: '26px',
    margin: '-13px 0 0 -13px',
    borderRadius: '50%',
    border: '2px solid rgba(239, 230, 207, 0.9)',
  } satisfies Partial<CSSStyleDeclaration>);
  root.appendChild(ring);
  const disc = document.createElement('div');
  Object.assign(disc.style, {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: '24px',
    height: '24px',
    margin: '-12px 0 0 -12px',
    borderRadius: '50%',
    background: 'rgba(27, 26, 34, 0.82)',
    border: '1px solid rgba(201, 162, 74, 0.7)',
  } satisfies Partial<CSSStyleDeclaration>);
  root.appendChild(disc);
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', String(7 * EAR_PX));
  svg.setAttribute('height', String(9 * EAR_PX));
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.style.position = 'absolute';
  EAR.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', String(x * EAR_PX));
      r.setAttribute('y', String(y * EAR_PX));
      r.setAttribute('width', String(EAR_PX));
      r.setAttribute('height', String(EAR_PX));
      r.setAttribute('fill', EAR_FILL[ch] ?? '#efe6cf');
      svg.appendChild(r);
    }),
  );
  root.appendChild(svg);
  return { root, ring };
}

const NEAR = 2;
const HOVER_PX = 46;

const TAG_STYLE: Partial<CSSStyleDeclaration> = {
  position: 'absolute',
  left: '0',
  top: '0',
  transform: 'translate(-50%, -100%)',
  padding: '2px 8px 3px',
  background: 'rgba(27, 26, 34, 0.86)',
  color: '#efe6cf',
  border: '1px solid rgba(201, 162, 74, 0.55)',
  borderRadius: '2px',
  font: '600 12px/1.2 "Noto Serif", Georgia, serif',
  letterSpacing: '0.02em',
  whiteSpace: 'nowrap',
  pointerEvents: 'auto',
  cursor: 'pointer',
  transition: 'opacity 140ms ease',
  userSelect: 'none',
};

const DETAIL_STYLE: Partial<CSSStyleDeclaration> = {
  display: 'none',
  marginTop: '1px',
  font: 'italic 400 11px/1.2 "Noto Serif", Georgia, serif',
  color: '#cfc4a8',
  textAlign: 'center',
};

const SEAL_STYLE: Partial<CSSStyleDeclaration> = {
  display: 'inline-block',
  marginLeft: '6px',
  width: '15px',
  height: '15px',
  lineHeight: '15px',
  textAlign: 'center',
  borderRadius: '50%',
  background: '#a3242b',
  color: '#f6e9d8',
  fontSize: '10px',
};

export interface LabelsProps {
  readonly specs: readonly LabelSpec[];
  readonly container: HTMLElement | null;
  readonly player: TilePos | null;
  readonly onExamine?: (id: string) => void;
  /** Hold the ripple still (deterministic frames). */
  readonly frozen?: boolean;
}

export function Labels({ specs, container, player, onExamine, frozen = false }: LabelsProps) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const examine = useRef(onExamine);
  examine.current = onExamine;

  interface Tag {
    readonly spec: LabelSpec;
    readonly el: HTMLDivElement;
    readonly world: THREE.Vector3;
    readonly detail: HTMLDivElement | null;
    readonly ear: { root: HTMLDivElement; ring: HTMLDivElement } | null;
  }
  // DOM tags are created in an effect (not a memo): StrictMode may run a memo
  // twice and keep one result, which would leave orphan tags in the overlay.
  const tags = useRef<Tag[]>([]);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!container) return;
    const made = specs.map((spec): Tag => {
      const el = document.createElement('div');
      Object.assign(el.style, TAG_STYLE);
      el.style.opacity = '0';
      el.dataset['label'] = spec.id;
      el.textContent = spec.name;
      if (spec.seal) {
        const seal = document.createElement('span');
        Object.assign(seal.style, SEAL_STYLE);
        seal.textContent = '⧗';
        seal.title = 'Costs a time slot';
        el.appendChild(seal);
      }
      let detail: HTMLDivElement | null = null;
      if (spec.detail) {
        detail = document.createElement('div');
        Object.assign(detail.style, DETAIL_STYLE);
        detail.textContent = spec.detail;
        el.appendChild(detail);
      }
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        examine.current?.(spec.id);
      });
      container.appendChild(el);
      const ear = spec.ear ? earGlyph() : null;
      if (ear) {
        ear.root.dataset['label'] = spec.id;
        container.appendChild(ear.root);
      }
      return { spec, el, world: new THREE.Vector3(spec.x, spec.y, spec.z), detail, ear };
    });
    tags.current = made;
    invalidate();
    return () => {
      made.forEach((t) => {
        t.el.remove();
        t.ear?.root.remove();
      });
      tags.current = [];
    };
  }, [specs, container, invalidate]);

  useEffect(() => {
    const canvas = gl.domElement;
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const leave = () => {
      pointer.current = null;
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerleave', leave);
    return () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
    };
  }, [gl]);

  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const phase = frozen ? 0.35 : (clock.elapsedTime / RIPPLE_SECONDS) % 1;
    // The camera rig moved the camera this frame; its view matrix is only
    // refreshed at render time, so refresh it before projecting.
    camera.updateMatrixWorld();
    const r = gl.domElement.getBoundingClientRect();
    for (const t of tags.current) {
      v.copy(t.world).project(camera);
      const sx = (v.x * 0.5 + 0.5) * r.width;
      const sy = (-v.y * 0.5 + 0.5) * r.height;
      const near = player !== null && Math.max(Math.abs(player.x - t.spec.tile.x), Math.abs(player.y - t.spec.tile.y)) <= NEAR;
      const p = pointer.current;
      const hover = p !== null && Math.hypot(p.x - sx, p.y - sy) < HOVER_PX;
      const onScreen = v.z < 1 && sx > -40 && sx < r.width + 40 && sy > -20 && sy < r.height + 40;
      t.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      t.el.style.opacity = !onScreen ? '0' : hover ? '1' : near ? '0.78' : '0';
      t.el.style.pointerEvents = onScreen && (hover || near) ? 'auto' : 'none';
      t.el.dataset['state'] = hover ? 'hover' : near ? 'near' : 'hidden';
      if (t.detail) t.detail.style.display = hover ? 'block' : 'none';
      if (t.ear) {
        // The ear rides above the head, clear of the name tag.
        // Over the head; lifted clear of the name tag while the tag shows.
        const lift = hover || near ? 46 : 20;
        t.ear.root.style.transform = `translate(${(sx - 7).toFixed(1)}px, ${(sy - lift).toFixed(1)}px)`;
        t.ear.root.style.opacity = onScreen ? (near || hover ? '1' : '0.72') : '0';
        t.ear.ring.style.transform = `scale(${(0.6 + 1.2 * phase).toFixed(3)})`;
        t.ear.ring.style.opacity = (0.85 * (1 - phase)).toFixed(3);
      }
    }
  });
  return null;
}
