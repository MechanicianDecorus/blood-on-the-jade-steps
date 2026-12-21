/**
 * M3 gate (docs/08, docs/02 §4, docs/05 §9): the pure battle staging. Every
 * arena stage is a well-formed map; every formation slot stands on open floor
 * at its authored height (front row in the pit, back row on the terraces);
 * enemies stand left and face right; lone duellists are centred; telegraph
 * banners keep their class colours; resting poses follow stance and status.
 */
import { describe, expect, it } from 'vitest';
import { applyEffects } from '../../src/core/rules/effects';
import { perceiveBattle, type PerceivedCombatant } from '../../src/core/scrutiny/perceiveBattle';
import type { ArenaId, EncounterId } from '../../src/core/schema';
import { ARENAS } from '../../src/engine/assets/arenas';
import { MANIFEST } from '../../src/engine/assets/manifest';
import { INTENT_STYLE, STANCE_GLYPH, planArena, restingAnim, stageActors, toStage } from '../../src/engine/battle/stage';
import { content, deepFreeze, draftOf, newRun } from '../helpers/run';

const ARENA_IDS = Object.keys(ARENAS) as ArenaId[];

function battleIn(encounter: EncounterId) {
  const r = applyEffects(deepFreeze(draftOf(newRun({ seed: 'jade-0001' }))), [{ kind: 'start_battle', encounter }], content);
  const battle = perceiveBattle(r.run, content);
  if (!battle) throw new Error(`no battle for ${encounter}`);
  return battle;
}

describe('arena stages', () => {
  it('ships the three M3 arenas, the Jade Summit (M6) and the Moon-Drinking Pool (M7), each in the manifest', () => {
    expect(ARENA_IDS.sort()).toEqual(['arena.back_alley', 'arena.forest_clearing', 'arena.jade_summit', 'arena.moon_pool', 'arena.stone_ring']);
    for (const id of ARENA_IDS) expect(MANIFEST.arenas[id]).toBe(ARENAS[id]);
  });

  it('every stage map is rectangular, its heights match, and its legend covers it', () => {
    for (const arena of Object.values(ARENAS)) {
      const { terrain, heights, legend } = arena.stage;
      const width = terrain[0]?.length ?? 0;
      expect(width, arena.id).toBeGreaterThan(0);
      expect(heights).toHaveLength(terrain.length);
      for (const [i, row] of terrain.entries()) {
        expect(row.length, `${arena.id} row ${i}`).toBe(width);
        expect(heights[i]?.length, `${arena.id} heights row ${i}`).toBe(width);
        for (const ch of row) expect(legend[ch], `${arena.id} '${ch}'`).toBeDefined();
      }
    }
  });

  it('every formation slot stands on open floor at its authored height', () => {
    for (const arena of Object.values(ARENAS)) {
      const { plan, origin, groundAt } = planArena(arena);
      for (const slot of [...arena.allySlots, ...arena.enemySlots]) {
        const [x, , z] = toStage(slot, origin);
        // ±1.6 covers the z re-centring of a partly filled side.
        for (const dz of [-1.6, 0, 1.6]) {
          const col = plan.columns.find((c) => c.x === Math.floor(x) && c.z === Math.floor(z + dz));
          expect(col?.kind, `${arena.id} at ${x},${z + dz}`).not.toMatch(/wall|water/);
          expect(groundAt(x, z + dz), `${arena.id} at ${x},${z + dz}`).toBeCloseTo(slot[1], 9);
        }
      }
      // Enemies left of centre, allies right.
      for (const s of arena.enemySlots) expect(s[0]).toBeLessThan(0);
      for (const s of arena.allySlots) expect(s[0]).toBeGreaterThan(0);
    }
  });

  it('every arena prop is a known prop', () => {
    for (const arena of Object.values(ARENAS)) for (const p of arena.props) expect(MANIFEST.props[p.prop], `${arena.id} ${p.prop}`).toBeDefined();
  });
});

describe('the Jade Summit (docs/06 §7)', () => {
  const summit = ARENAS['arena.jade_summit']!;
  const { plan, origin, groundAt } = planArena(summit);

  it('a flight of jade steps climbs, row by row, to the elders\' dais under its roof', () => {
    const ramps = plan.ramps.filter((r) => r.toward === 'n');
    expect(ramps.length).toBe(3 * 18);
    expect([...new Set(ramps.map((r) => r.high - r.low))]).toEqual([0.5]);
    expect(plan.roofs.map((r) => r.key)).toContain('elders_dais');
    expect(summit.tints?.stairs).toBeDefined();
    expect(summit.tints?.flagstone).toBeDefined();
    expect(summit.drift).toBe('petals');
  });

  it('seats the Examiner between the elders on the dais, above the court', () => {
    const judges = summit.props.filter((p) => p.prop.startsWith('npc_'));
    expect(judges.map((p) => p.prop)).toContain('npc_examiner_yan');
    for (const j of judges) {
      const [x, , z] = toStage(j.position, origin);
      expect(groundAt(x, z), j.prop).toBeCloseTo(2.5, 9);
    }
    expect(groundAt(origin.x, origin.z)).toBe(0);
  });
});

describe('staged actors', () => {
  it('a duel centres both fighters, enemies left and mirrored to face right', () => {
    const battle = battleIn('enc.spar_zhao');
    const arena = ARENAS[battle.arena]!;
    const plan = planArena(arena);
    const actors = stageActors(battle, arena, plan);
    expect(actors).toHaveLength(battle.combatants.length);
    const hero = actors.find((a) => a.protagonist)!;
    const foe = actors.find((a) => a.side === 'enemies')!;
    expect(hero.mirror).toBe(false);
    expect(foe.mirror).toBe(true);
    expect(foe.position[0]).toBeLessThan(hero.position[0]);
    expect(hero.position[2]).toBeCloseTo(plan.origin.z, 9);
    expect(foe.position[2]).toBeCloseTo(plan.origin.z, 9);
    expect(hero.anim).toMatch(/^stance_/);
  });

  it('a gang fills its formation in distinct places', () => {
    const battle = battleIn('enc.alley_shakedown');
    const arena = ARENAS[battle.arena]!;
    const actors = stageActors(battle, arena, planArena(arena));
    const foes = actors.filter((a) => a.side === 'enemies');
    expect(foes.length).toBeGreaterThan(1);
    expect(new Set(foes.map((a) => a.position.join(','))).size).toBe(foes.length);
  });
});

describe('telegraph styling and resting poses', () => {
  it('keeps the banner glyphs and colours per intent class', () => {
    expect(Object.fromEntries(Object.entries(INTENT_STYLE).map(([k, v]) => [k, v.glyph]))).toEqual({ heavy: '斩', feint: '诈', qi: '掌', chant: '咒', strike: '击' });
    expect(INTENT_STYLE.heavy.color).toBe('#d0391f');
    expect(new Set(Object.values(INTENT_STYLE).map((s) => s.color)).size).toBe(5);
    expect(Object.values(STANCE_GLYPH)).toEqual(['剑', '守', '闪', '破']);
  });

  it('rests in stance, casts while charging Qi or a chant, staggers when broken', () => {
    const battle = battleIn('enc.spar_zhao');
    const hero = battle.combatants.find((c) => c.kind === 'protagonist')!;
    const foe = battle.combatants.find((c) => c.side === 'enemies')!;
    const anims = ['idle', 'ready', 'attack', 'hurt', 'stagger', 'cast', 'stance_guard'];
    expect(restingAnim({ ...hero, stance: 'guard' }, anims)).toBe('stance_guard');
    const charging = (cls: 'qi' | 'chant' | 'heavy'): PerceivedCombatant => ({ ...foe, telegraph: foe.telegraph ? { ...foe.telegraph, class: cls } : null });
    if (foe.telegraph) {
      expect(restingAnim(charging('chant'), anims)).toBe('cast');
      expect(restingAnim(charging('heavy'), anims)).toBe('ready');
    }
    expect(restingAnim({ ...foe, statuses: [{ status: 'stagger', turns: 1, stacks: 1 }] }, anims)).toBe('stagger');
    expect(restingAnim({ ...foe, defeated: true }, ['idle'])).toBe('idle');
  });
});
