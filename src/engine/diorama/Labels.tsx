/**
 * @module engine/diorama/Labels
 * Diegetic ink labels (docs/02 §7). Each interactable gets a small DOM tag in a
 * container the UI owns; every frame it is moved to its projected anchor.
 * A tag shows when the player is within two tiles (faint) or the pointer is
 * near it (full); slot-consuming spots carry a ⧗ seal. Clicking a tag asks to
 * examine it. The engine may not import react-dom, so the tags are plain DOM.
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
}

export function Labels({ specs, container, player, onExamine }: LabelsProps) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const examine = useRef(onExamine);
  examine.current = onExamine;

  interface Tag {
    readonly spec: LabelSpec;
    readonly el: HTMLDivElement;
    readonly world: THREE.Vector3;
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
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        examine.current?.(spec.id);
      });
      container.appendChild(el);
      return { spec, el, world: new THREE.Vector3(spec.x, spec.y, spec.z) };
    });
    tags.current = made;
    invalidate();
    return () => {
      made.forEach((t) => t.el.remove());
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
  useFrame(() => {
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
    }
  });
  return null;
}
