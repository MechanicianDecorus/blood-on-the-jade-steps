/**
 * @module engine/battle/BattleCamera
 * The battle camera (docs/02 §4): three authored shots per arena. The
 * establishing shot opens the fight, then the camera settles over the allies'
 * shoulder for the command shot; a Counter-Art cuts in low and close on the
 * two front lines (slid along them to the attacker it answered) and drifts back.
 * Position, aim, field of view and the depth-of-field focus all ease between
 * shots, so every move is also a focus pull. Trauma from the stage director
 * shakes and rolls the frame. Under `freeze=1` it snaps to the shot.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { CombatantId } from '../../core/schema/index.ts';
import type { ArenaDef, CameraShot } from '../assets/schema.ts';
import type { ShotCue } from '../feel/beats.ts';
import type { StageDirector } from '../feel/director.ts';
import { shake } from '../feel/trauma.ts';
import { currentFeelScales } from '../settings.ts';
import type { ArenaPlan, StagedActor } from './stage.ts';
import { toStage } from './stage.ts';

/** How long the establishing shot holds before the command shot. */
export const ESTABLISHING_SECONDS = 1.6;
const EASE_RATE = 3.2;
const CUT_RATE = 11;

export interface Lens {
  focusDistance: number;
  focusRange: number;
  bokehScale: number;
}

export function createLens(shot: CameraShot): Lens {
  return { focusDistance: shot.focusDistance, focusRange: 2.6, bokehScale: shot.bokehScale };
}

export interface BattleCameraProps {
  readonly arena: ArenaDef;
  readonly plan: ArenaPlan;
  readonly actors: readonly StagedActor[];
  readonly director: StageDirector;
  readonly lens: Lens;
  readonly frozen: boolean;
  /** Forces a shot (screenshots, `?shot=`); otherwise the rig chooses. */
  readonly shot: ShotCue | null;
  /** Combatant the counter shot frames when forced. */
  readonly focus: CombatantId | null;
}

interface Pose {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
  focus: number;
  bokeh: number;
}

export function BattleCamera({ arena, plan, actors, director, lens, frozen, shot, focus }: BattleCameraProps) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const live = useRef<Pose | null>(null);
  const opened = useRef<number | null>(null);
  const goal = useMemo<Pose>(() => ({ position: new THREE.Vector3(), target: new THREE.Vector3(), fov: 24, focus: 10, bokeh: 2 }), []);
  const tmp = useMemo(() => ({ right: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3() }), []);

  useFrame((_, delta) => {
    const now = director.clock.time;
    if (opened.current === null) opened.current = now;
    const cue: ShotCue = shot ?? director.shot?.shot ?? (now - opened.current < ESTABLISHING_SECONDS && !frozen ? 'establishing' : 'command');
    const def = arena.shots[cue];
    const position = toStage(def.position, plan.origin);
    const target = toStage(def.target, plan.origin);
    goal.position.set(...position);
    goal.target.set(...target);
    if (cue === 'counter') {
      // Slide the two-shot along the line to the fighter it is about (and up onto its terrace).
      const who = actors.find((a) => a.id === (shot ? focus : (director.shot?.focus ?? focus)));
      if (who) {
        const dz = who.position[2] - target[2];
        const dy = who.position[1] - plan.groundAt(target[0], target[2]);
        goal.position.y += dy;
        goal.position.z += dz;
        goal.target.y += dy;
        goal.target.z += dz;
      }
    }
    goal.fov = def.fov;
    goal.focus = def.focusDistance;
    goal.bokeh = def.bokehScale;

    if (!live.current || frozen) {
      live.current = { position: goal.position.clone(), target: goal.target.clone(), fov: goal.fov, focus: goal.focus, bokeh: goal.bokeh };
    } else {
      const k = 1 - Math.exp(-delta * (cue === 'counter' ? CUT_RATE : EASE_RATE));
      const L = live.current;
      L.position.lerp(goal.position, k);
      L.target.lerp(goal.target, k);
      L.fov += (goal.fov - L.fov) * k;
      L.focus += (goal.focus - L.focus) * k;
      L.bokeh += (goal.bokeh - L.bokeh) * k;
    }
    const L = live.current;
    camera.position.copy(L.position);
    camera.lookAt(L.target);
    if (camera.fov !== L.fov) {
      camera.fov = L.fov;
      camera.updateProjectionMatrix();
    }
    // Screen-shake scale (settings; 0 under reduced motion) scales the shake, not the trauma.
    const amount = currentFeelScales().shake;
    const raw = shake(director.trauma, now);
    const s = { x: raw.x * amount, y: raw.y * amount, roll: raw.roll * amount };
    if (s.x !== 0 || s.y !== 0) {
      tmp.fwd.subVectors(L.target, L.position).normalize();
      tmp.right.crossVectors(tmp.fwd, camera.up).normalize();
      tmp.up.crossVectors(tmp.right, tmp.fwd).normalize();
      camera.position.addScaledVector(tmp.right, s.x).addScaledVector(tmp.up, s.y);
      camera.rotateZ(s.roll);
    }
    lens.focusDistance = L.focus;
    lens.bokehScale = L.bokeh;
  }, -10);
  return null;
}
