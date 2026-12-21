/**
 * @module engine/battle/BattleScene
 * The battle stage (docs/02 §4, docs/05 §9, docs/08 M3). The arena is built
 * by the diorama's own builders (textured columns, roofs, water, sprite props
 * and bamboo framing) and lit by the same time-of-day rig, bent by the arena
 * (its sun, its lanterns), tinted and dressed by it (jade paving, falling
 * petals). Combatants stand on their formation slots, allies right and
 * enemies left; telegraphs show as banners and charging rings. Each
 * batch of battle events is choreographed into beats on the hit-stop clock:
 * sparks, number pops, shake, the counter shot, the stagger shudder.
 *
 * The scene reads only the perceived battle (the Perception Firewall: a
 * telegraph is its shown face) and the event stream.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { PerceivedBattle } from '../../core/scrutiny/perceiveBattle.ts';
import type { BattleEvent, CombatantId, IntentClass, MoonPhase, TimeSlot, Weather } from '../../core/schema/index.ts';
import { resolveLighting } from '../assets/lighting.ts';
import type { ArenaDef } from '../assets/schema.ts';
import { Billboards, createSpriteUniforms } from '../diorama/Billboards.tsx';
import { Framing } from '../diorama/Framing.tsx';
import { Lighting } from '../diorama/Lighting.tsx';
import { Roofs } from '../diorama/Roofs.tsx';
import { Terrain } from '../diorama/Terrain.tsx';
import type { MoonDisc } from '../diorama/moonPool.ts';
import { createWaterUniforms, Water } from '../diorama/Water.tsx';
import { WeatherParticles } from '../diorama/Weather.tsx';
import { choreograph, choreographyLength, type ShotCue } from '../feel/beats.ts';
import { createStageDirector, enqueueBeats, tickStage } from '../feel/director.ts';
import { createSparkField, Sparks } from '../feel/Sparks.tsx';
import { PostFX } from '../postfx/PostFX.tsx';
import { currentFeelScales } from '../settings.ts';
import { BattleCamera, createLens } from './BattleCamera.tsx';
import { Fighters } from './Fighters.tsx';
import { Petals } from './Petals.tsx';
import { hideFighters, registerRedraw } from './probe.ts';
import { BattleOverlay, type PopRequest } from './Overlay.tsx';
import { planArena, stageActors } from './stage.ts';

export interface BattleBatch {
  /** Monotonic: a new batch has a higher seq than the last. */
  readonly seq: number;
  readonly events: readonly BattleEvent[];
}

export interface BattleSceneProps {
  readonly battle: PerceivedBattle;
  readonly arena: ArenaDef;
  readonly batch: BattleBatch | null;
  readonly slot: TimeSlot;
  readonly weather: Weather;
  readonly moon: MoonPhase;
  readonly frozen: boolean;
  readonly overlayRoot: HTMLElement | null;
  /** Forced camera shot (screenshots); null lets the rig choose. */
  readonly shot: ShotCue | null;
}

const SPARK_LIFT = 0.55;

export function BattleScene({ battle, arena, batch, slot, weather, moon, frozen, overlayRoot, shot }: BattleSceneProps) {
  const arenaPlan = useMemo(() => planArena(arena), [arena]);
  const { plan } = arenaPlan;
  const actors = useMemo(() => stageActors(battle, arena, arenaPlan), [battle, arena, arenaPlan]);
  const telegraphs = useMemo(() => {
    const m = new Map<CombatantId, { cls: IntentClass; chargeLeft: number }>();
    for (const c of battle.combatants) if (c.telegraph && !c.defeated) m.set(c.id, { cls: c.telegraph.class, chargeLeft: c.telegraph.chargeLeft });
    return m;
  }, [battle]);
  const director = useMemo(createStageDirector, []);
  const sparks = useMemo(() => createSparkField(), []);
  const anchors = useMemo(() => new Map<CombatantId, THREE.Vector3>(), []);
  const pops = useMemo<PopRequest[]>(() => [], []);
  const lens = useMemo(() => createLens(arena.shots.command), [arena]);
  const water = useMemo(createWaterUniforms, []);
  const sprites = useMemo(createSpriteUniforms, []);
  const flash = useMemo(() => ({ value: 0 }), []);
  const lighting = useMemo(() => resolveLighting(slot, weather, moon, arena.lighting), [slot, weather, moon, arena]);
  const centre = useMemo(() => new THREE.Vector3(arenaPlan.origin.x, 0, arenaPlan.origin.z), [arenaPlan]);
  const bounds = useMemo(() => ({ width: plan.width, depth: plan.depth }), [plan]);
  const moonDisc = useMemo<MoonDisc | null>(() => {
    const d = arena.moonDisc;
    return d ? { x: d.at[0] + arenaPlan.origin.x, z: d.at[1] + arenaPlan.origin.z, radius: d.radius, bite: 1 } : null;
  }, [arena, arenaPlan]);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    registerRedraw(() => invalidate());
    return () => {
      registerRedraw(null);
      hideFighters([]);
    };
  }, [invalidate]);

  // Choreograph each new batch against the battle as it stood before it.
  const before = useRef<PerceivedBattle>(battle);
  const seen = useRef<number>(batch?.seq ?? 0);
  useEffect(() => {
    if (!batch || batch.seq <= seen.current) {
      before.current = battle;
      return;
    }
    seen.current = batch.seq;
    const prior = before.current;
    const byId = new Map(prior.combatants.map((c) => [c.id, c]));
    const hero = prior.combatants.find((c) => c.kind === 'protagonist');
    const beats = choreograph(batch.events, {
      sideOf: (id) => byId.get(id)?.side ?? battle.combatants.find((c) => c.id === id)?.side,
      shownClass: (id) => byId.get(id)?.telegraph?.class,
      protagonist: hero?.id ?? null,
    });
    if (!frozen) enqueueBeats(director, beats, choreographyLength(beats));
    before.current = battle;
  }, [batch, battle, director, frozen]);

  const origin = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, delta) => {
    const scales = currentFeelScales();
    director.scales.hitStop = scales.hitStop;
    director.scales.vignette = scales.vignette;
    const t0 = director.clock.time;
    const fired = tickStage(director, frozen ? 0 : Math.min(delta, 0.1));
    for (const b of fired) {
      if (b.kind === 'sparks') {
        const a = anchors.get(b.target);
        if (a) sparks.spawn(origin.copy(a).setY(a.y - SPARK_LIFT - 0.4), b.palette, b.count);
      } else if (b.kind === 'pop') {
        pops.push({ target: b.target, text: b.text, tone: b.tone });
      }
    }
    sparks.step(director.clock.time - t0);
  });

  return (
    <group name="battle">
      <Terrain plan={plan} {...(arena.tints ? { tints: arena.tints } : {})} />
      <Roofs roofs={plan.roofs} />
      <Water plan={plan} uniforms={water} frozen={frozen} moon={moonDisc} />
      <Billboards plan={plan} uniforms={sprites} frozen={frozen} glow={lighting.lanternMult} faceCamera />
      <Framing width={plan.width} depth={plan.depth} />
      <Fighters actors={actors} telegraphs={telegraphs} director={director} anchors={anchors} />
      <Sparks field={sparks} />
      <Lighting plan={plan} slot={slot} weather={weather} moon={moon} focus={centre} frozen={frozen} water={water} flash={flash} arena={arena.lighting} />
      <WeatherParticles weather={weather} width={bounds.width} depth={bounds.depth} frozen={frozen} flash={flash} />
      {arena.drift === 'petals' && <Petals width={bounds.width} depth={bounds.depth} frozen={frozen} />}
      <BattleCamera
        arena={arena}
        plan={arenaPlan}
        actors={actors}
        director={director}
        lens={lens}
        frozen={frozen}
        shot={shot}
        focus={battle.combatants.find((c) => c.side === 'enemies' && !c.defeated)?.id ?? null}
      />
      <BattleOverlay container={overlayRoot} combatants={battle.combatants} active={battle.active} anchors={anchors} director={director} pops={pops} />
      <PostFX lighting={lighting} frozen={frozen} flash={flash} lens={lens} place={arena.id} slot={slot} />
    </group>
  );
}
