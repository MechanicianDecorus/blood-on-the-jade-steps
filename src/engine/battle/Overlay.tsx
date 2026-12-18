/**
 * @module engine/battle/Overlay
 * The battle's diegetic DOM layer (docs/05 §3, §9), in the overlay the UI
 * owns above the canvas. Over every living combatant: a name plate with HP
 * and posture, and while it telegraphs, the intent banner (斩 heavy in
 * vermilion, 诈 feint amber, 掌 qi violet, 咒 chant teal, 击 strike grey),
 * its shown name and the turns of charge left; a jade ◆ marks whoever acts
 * now. Number and glyph pops float up
 * where blows land; a red vignette bleeds in on a Qi-deviation backlash.
 * Plain DOM (the engine may not import react-dom), moved every frame.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { PerceivedCombatant } from '../../core/scrutiny/perceiveBattle.ts';
import type { CombatantId } from '../../core/schema/index.ts';
import type { PopTone } from '../feel/beats.ts';
import type { StageDirector } from '../feel/director.ts';
import { INTENT_STYLE } from './stage.ts';

const FONT = '"Noto Serif", Georgia, serif';

const PLATE_STYLE: Partial<CSSStyleDeclaration> = {
  position: 'absolute',
  left: '0',
  top: '0',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '3px',
  pointerEvents: 'none',
  whiteSpace: 'nowrap',
  font: `600 11px/1.15 ${FONT}`,
  color: '#efe6cf',
  textShadow: '0 1px 2px rgba(0,0,0,0.85)',
  willChange: 'transform',
};

const POP_TONE: Readonly<Record<PopTone, { color: string; size: number }>> = {
  damage: { color: '#f4ecd8', size: 20 },
  heavy: { color: '#ff7a52', size: 26 },
  posture: { color: '#e2bf62', size: 16 },
  heal: { color: '#8ff0b8', size: 20 },
  break: { color: '#ffd45a', size: 38 },
  counter: { color: '#ff4a2e', size: 40 },
  status: { color: '#c9a2ff', size: 18 },
  note: { color: '#e8dcb8', size: 20 },
};

interface Plate {
  readonly root: HTMLDivElement;
  readonly banner: HTMLDivElement;
  readonly name: HTMLDivElement;
  readonly hp: HTMLDivElement;
  readonly posture: HTMLDivElement;
}

function bar(color: string): [HTMLDivElement, HTMLDivElement] {
  const track = document.createElement('div');
  Object.assign(track.style, { width: '64px', height: '4px', background: 'rgba(14,13,18,0.8)', border: '1px solid rgba(0,0,0,0.6)', borderRadius: '1px' });
  const fill = document.createElement('div');
  Object.assign(fill.style, { height: '100%', width: '100%', background: color, transition: 'width 220ms ease' });
  track.appendChild(fill);
  return [track, fill];
}

function makePlate(container: HTMLElement, id: CombatantId): Plate {
  const root = document.createElement('div');
  Object.assign(root.style, PLATE_STYLE);
  root.dataset['plate'] = id;
  const banner = document.createElement('div');
  Object.assign(banner.style, { display: 'none', alignItems: 'center', gap: '6px', padding: '3px 9px 3px 4px', borderRadius: '2px', background: 'rgba(20,18,26,0.88)' });
  banner.dataset['banner'] = id;
  const name = document.createElement('div');
  const [hpTrack, hp] = bar('#c8463a');
  const [postureTrack, posture] = bar('#d9b25a');
  postureTrack.style.height = '3px';
  root.append(banner, name, hpTrack, postureTrack);
  container.appendChild(root);
  return { root, banner, name, hp, posture };
}

function fillBanner(el: HTMLDivElement, c: PerceivedCombatant): void {
  const t = c.telegraph;
  el.style.display = t ? 'flex' : 'none';
  if (!t) return;
  const style = INTENT_STYLE[t.class];
  const key = `${t.shown}|${t.chargeLeft}|${t.class}`;
  if (el.dataset['key'] === key) return;
  el.dataset['key'] = key;
  el.dataset['class'] = t.class;
  el.style.border = `1px solid ${style.color}`;
  el.style.boxShadow = `0 0 10px ${style.color}66`;
  el.replaceChildren();
  const glyph = document.createElement('span');
  Object.assign(glyph.style, { display: 'inline-block', width: '22px', height: '22px', lineHeight: '22px', textAlign: 'center', borderRadius: '2px', background: style.color, color: '#16141b', font: `700 15px/22px ${FONT}` });
  glyph.textContent = style.glyph;
  const label = document.createElement('span');
  Object.assign(label.style, { color: style.color, font: `600 12px/1.1 ${FONT}` });
  label.textContent = t.name;
  el.append(glyph, label);
  if (t.chargeLeft > 0) {
    const pips = document.createElement('span');
    Object.assign(pips.style, { color: '#efe6cf', letterSpacing: '1px', fontSize: '10px' });
    pips.textContent = '◆'.repeat(t.chargeLeft);
    pips.title = `${t.chargeLeft} turn${t.chargeLeft === 1 ? '' : 's'} of charge left`;
    el.append(pips);
  }
}

/** Seconds a pop stays up: number pops, then the big 反 / 崩 glyphs. */
export const POP_LIFE = { small: 1.05, big: 1.4 } as const;

/**
 * A pop's motion over its life `u` in 0..1: `[lift px, scale, opacity]`. It
 * punches in over the first tenth, holds while it drifts up, then fades.
 */
export function popCurve(u: number): readonly [number, number, number] {
  const t = Math.min(1, Math.max(0, u));
  const lift = 44 * (1 - (1 - t) * (1 - t));
  if (t < 0.1) {
    const k = t / 0.1;
    return [lift, 0.6 + 0.55 * k, k];
  }
  if (t < 0.25) return [lift, 1.15 - ((t - 0.1) / 0.15) * 0.15, 1];
  if (t < 0.65) return [lift, 1, 1];
  return [lift, 1 - ((t - 0.65) / 0.35) * 0.05, 1 - (t - 0.65) / 0.35];
}

interface LivePop {
  readonly el: HTMLDivElement;
  readonly target: CombatantId;
  readonly x: number;
  readonly y: number;
  age: number;
  readonly life: number;
}

export interface PopRequest {
  readonly target: CombatantId;
  readonly text: string;
  readonly tone: PopTone;
}

export interface BattleOverlayProps {
  readonly container: HTMLElement | null;
  readonly combatants: readonly PerceivedCombatant[];
  /** Whoever acts now: a jade ◆ on their plate. */
  readonly active: CombatantId | null;
  readonly anchors: ReadonlyMap<CombatantId, THREE.Vector3>;
  readonly director: StageDirector;
  /** Filled by the scene with pops that fired this frame; drained here. */
  readonly pops: PopRequest[];
}

export function BattleOverlay({ container, combatants, active, anchors, director, pops }: BattleOverlayProps) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const plates = useRef(new Map<CombatantId, Plate>());
  const vignette = useRef<HTMLDivElement | null>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  const live = useRef<LivePop[]>([]);

  useEffect(() => {
    if (!container) return;
    const vig = document.createElement('div');
    Object.assign(vig.style, { position: 'absolute', inset: '0', pointerEvents: 'none', opacity: '0', background: 'radial-gradient(ellipse at center, rgba(0,0,0,0) 45%, rgba(150,12,10,0.55) 82%, rgba(110,0,0,0.85) 100%)' });
    vig.dataset['vignette'] = 'backlash';
    container.appendChild(vig);
    vignette.current = vig;
    const made = plates.current;
    const popping = live;
    return () => {
      vig.remove();
      for (const p of made.values()) p.root.remove();
      made.clear();
      for (const l of popping.current) l.el.remove();
      popping.current = [];
    };
  }, [container]);

  useEffect(() => {
    if (!container) return;
    const live = new Set(combatants.map((c) => c.id));
    for (const [id, p] of plates.current) {
      if (!live.has(id)) {
        p.root.remove();
        plates.current.delete(id);
      }
    }
    for (const c of combatants) {
      let p = plates.current.get(c.id);
      if (!p) {
        p = makePlate(container, c.id);
        plates.current.set(c.id, p);
      }
      const now = c.id === active;
      p.name.textContent = now ? `◆ ${c.name}` : c.name;
      p.name.style.color = now ? '#8ff0c4' : '';
      p.root.dataset['active'] = now ? '1' : '0';
      p.hp.style.width = `${Math.round((100 * Math.max(0, c.hp)) / Math.max(1, c.stats.maxHp))}%`;
      p.posture.style.width = `${Math.round((100 * Math.max(0, c.posture)) / Math.max(1, c.stats.maxPosture))}%`;
      fillBanner(p.banner, c);
      p.root.dataset['defeated'] = c.defeated ? '1' : '0';
    }
  }, [combatants, active, container]);

  useFrame((_, delta) => {
    camera.updateMatrixWorld();
    const r = gl.domElement.getBoundingClientRect();
    const place = (world: THREE.Vector3): [number, number, boolean] => {
      v.copy(world).project(camera);
      return [(v.x * 0.5 + 0.5) * r.width, (-v.y * 0.5 + 0.5) * r.height, v.z < 1];
    };
    for (const [id, p] of plates.current) {
      const a = anchors.get(id);
      const gone = p.root.dataset['defeated'] === '1';
      if (!a || gone) {
        p.root.style.opacity = '0';
        continue;
      }
      const [sx, sy, front] = place(a);
      p.root.style.opacity = front ? '1' : '0';
      p.root.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
    }
    if (vignette.current) vignette.current.style.opacity = director.vignette.toFixed(3);
    if (!container) {
      pops.length = 0;
      return;
    }
    for (const pop of pops.splice(0)) {
      const a = anchors.get(pop.target);
      if (!a) continue;
      const [sx, sy] = place(a);
      const tone = POP_TONE[pop.tone];
      const el = document.createElement('div');
      Object.assign(el.style, {
        position: 'absolute',
        left: '0',
        top: '0',
        pointerEvents: 'none',
        color: tone.color,
        font: `800 ${tone.size}px/1 ${FONT}`,
        textShadow: '0 2px 0 #1b1a22, 0 0 8px rgba(0,0,0,0.7)',
        whiteSpace: 'nowrap',
        willChange: 'transform, opacity',
      });
      el.dataset['pop'] = pop.tone;
      el.textContent = pop.text;
      container.appendChild(el);
      const big = pop.tone === 'counter' || pop.tone === 'break';
      // Stagger simultaneous pops on one target so they do not print over each other.
      const stack = live.current.filter((l) => l.target === pop.target && l.age < 0.25).length;
      live.current.push({ el, target: pop.target, x: sx + ((pop.text.length * 7) % 23) - 11, y: sy + 52 - stack * 22, age: 0, life: big ? POP_LIFE.big : POP_LIFE.small });
    }
    // Pops run on real time (not the hit-stopped clock): they read as UI.
    const dt = Math.min(delta, 0.1);
    live.current = live.current.filter((l) => {
      l.age += dt;
      if (l.age >= l.life) {
        l.el.remove();
        return false;
      }
      const [lift, scale, opacity] = popCurve(l.age / l.life);
      l.el.style.opacity = opacity.toFixed(3);
      l.el.style.transform = `translate(${l.x.toFixed(1)}px, ${(l.y - lift).toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
      return true;
    });
  });
  return null;
}
