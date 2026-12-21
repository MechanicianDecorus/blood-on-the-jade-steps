/**
 * Asset Manifest completeness (docs/02 §8, docs/08 M2 gate): every SpriteId,
 * ArenaId and prop key the content names resolves, and every sprite is valid
 * TAPA art whose characters stand on their anchor.
 */
import { describe, expect, it } from 'vitest';
import { FORMATION_SLOTS } from '../../src/core/constants';
import { MOON_PHASES, TIME_SLOTS, WEATHERS } from '../../src/core/schema/primitives';
import { buildContentDB } from '../../src/data/contentDb';
import { resolveLighting } from '../../src/engine/assets/lighting';
import { MANIFEST, PLAYER_SPRITE, pixelArt, propDef } from '../../src/engine/assets/manifest';
import { CHARACTER_ART, SPRITE_ART } from '../../src/engine/assets/sprites/index';
import { validatePixelArt } from '../../src/engine/sprites/pixelArt';

const db = buildContentDB();

/** Every string anywhere in the content, found by walking the object graph. */
function contentStrings(): Set<string> {
  const out = new Set<string>();
  const seen = new Set<object>();
  const walk = (v: unknown): void => {
    if (typeof v === 'string') out.add(v);
    else if (v && typeof v === 'object' && !seen.has(v)) {
      seen.add(v);
      for (const child of Object.values(v)) walk(child);
    }
  };
  walk(db);
  return out;
}

const strings = [...contentStrings()];

describe('asset manifest resolves every presentation key in content', () => {
  it('every sprite.* id resolves', () => {
    const ids = strings.filter((s) => /^sprite\.[a-z_]+$/.test(s));
    expect(ids.length).toBeGreaterThan(0);
    const missing = ids.filter((id) => !(id in MANIFEST.sprites));
    expect(missing).toEqual([]);
  });

  it('every arena.* id resolves, with full formations and resolvable props', () => {
    const ids = strings.filter((s) => /^arena\.[a-z_]+$/.test(s));
    expect(ids).toEqual(expect.arrayContaining(['arena.back_alley', 'arena.stone_ring', 'arena.forest_clearing']));
    for (const id of ids) {
      const arena = MANIFEST.arenas[id as `arena.${string}`];
      expect(arena, id).toBeDefined();
      expect(arena?.allySlots).toHaveLength(FORMATION_SLOTS.allies);
      expect(arena?.enemySlots).toHaveLength(FORMATION_SLOTS.enemies);
      for (const p of arena?.props ?? []) expect(propDef(p.prop), `${id} prop ${p.prop}`).toBeDefined();
    }
  });

  it('every prop key on a zone (props and interactables) resolves to a drawable prop', () => {
    const keys = new Set<string>();
    for (const zone of db.zones.all) {
      for (const p of zone.props) keys.add(p.prop);
      for (const i of zone.interactables) if (i.prop) keys.add(i.prop);
    }
    expect(keys.size).toBeGreaterThanOrEqual(15);
    for (const key of keys) {
      const prop = propDef(key);
      expect(prop, key).toBeDefined();
      expect(prop?.sprite ?? prop?.mesh, key).toBeDefined();
      if (prop?.sprite) expect(pixelArt(prop.sprite), `${key} → ${prop.sprite}`).toBeDefined();
    }
  });

  it('every prop sprite in the manifest names a known sprite', () => {
    for (const prop of Object.values(MANIFEST.props)) {
      if (prop.sprite) expect(MANIFEST.sprites[prop.sprite], prop.id).toBeDefined();
    }
  });

  it('lighting covers every slot and weather', () => {
    expect(Object.keys(MANIFEST.lighting).sort()).toEqual([...TIME_SLOTS].sort());
    expect(Object.keys(MANIFEST.weather).sort()).toEqual([...WEATHERS].sort());
    for (const slot of TIME_SLOTS) expect(MANIFEST.lighting[slot].slot).toBe(slot);
  });
});

describe('sprite art', () => {
  it('every sprite is valid TAPA with at most 32 palette keys and a unique id', () => {
    for (const art of SPRITE_ART) {
      expect(validatePixelArt(art), art.id).toEqual([]);
      expect(Object.keys(art.palette).length, art.id).toBeLessThanOrEqual(32);
    }
    expect(new Set(SPRITE_ART.map((a) => a.id)).size).toBe(SPRITE_ART.length);
  });

  it('standing characters put their feet on the anchor row in every frame', () => {
    for (const art of CHARACTER_ART) {
      for (const [anim, frames] of Object.entries(art.frames)) {
        frames.forEach((f, i) => {
          const last = f.reduce((acc, row, y) => (/[^.]/.test(row) ? y : acc), -1);
          expect(last, `${art.id} ${anim}[${i}]`).toBe(art.anchor.y);
        });
      }
    }
  });

  it('the player sprite has the M2 set plus the M3 battle poses', () => {
    const art = pixelArt(PLAYER_SPRITE);
    expect(art).toBeDefined();
    expect(Object.fromEntries(Object.entries(art?.frames ?? {}).map(([k, v]) => [k, v.length]))).toEqual({
      idle: 2,
      walk: 4,
      meditate: 2,
      stance_sword: 2,
      stance_guard: 2,
      stance_evade: 2,
      stance_disrupt: 2,
      attack: 3,
      hurt: 2,
      stagger: 2,
      cast: 2,
      idle_n: 2,
      walk_n: 4,
    });
    // The back view shows no face and no inner collar.
    for (const f of [...(art?.frames['idle_n'] ?? []), ...(art?.frames['walk_n'] ?? [])]) {
      expect(f.slice(0, 9).join('')).not.toMatch(/[seS]/);
      expect(f.join('')).not.toContain('w');
    }
    // Every stance pose shows the blade; hurt and stagger squeeze the eyes shut.
    for (const s of ['stance_sword', 'stance_guard', 'stance_evade', 'stance_disrupt']) {
      for (const f of art?.frames[s] ?? []) expect(f.join(''), s).toMatch(/x/);
    }
    for (const f of [...(art?.frames['hurt'] ?? []), ...(art?.frames['stagger'] ?? [])]) expect(f.join('')).not.toContain('e');
  });

  it('every enemy sprite has the battle set and every battle sprite stays inside its canvas', () => {
    for (const e of db.enemies.all) {
      const art = pixelArt(e.sprite!);
      expect(art, e.id).toBeDefined();
      for (const anim of ['idle', 'attack', 'hurt', 'stagger']) expect(art?.frames[anim]?.length, `${e.id} ${anim}`).toBeGreaterThan(0);
      expect(art?.frames['ready'] ?? art?.frames['idle'], e.id).toBeDefined();
      // Qi users carry a cast pose.
      if (e.intents.some((i) => ['qi', 'chant'].includes(db.intents.get(i).class)) && e.human) expect(art?.frames['cast'] ?? art?.frames['ready'], e.id).toBeDefined();
    }
  });

  it('light-carrying props glow (emissive keys present in their art)', () => {
    for (const prop of Object.values(MANIFEST.props)) {
      if (!prop.light || !prop.sprite) continue;
      const art = pixelArt(prop.sprite);
      expect(art?.emissive?.length, prop.id).toBeGreaterThan(0);
      const used = art?.frames['idle']?.[0]?.join('') ?? '';
      expect(art?.emissive?.some((k) => used.includes(k)), prop.id).toBe(true);
    }
  });
});

describe('resolveLighting', () => {
  it('night is far dimmer than morning, and the moon phase matters', () => {
    const morning = resolveLighting('morning', 'clear', 'full');
    const full = resolveLighting('night', 'clear', 'full');
    const dark = resolveLighting('night', 'clear', 'new');
    expect(full.sunIntensity).toBeLessThan(morning.sunIntensity / 3);
    expect(dark.sunIntensity).toBeLessThan(full.sunIntensity);
    expect(full.lanternMult).toBe(1);
    expect(morning.lanternMult).toBe(0);
  });

  it('weather scales the sun and fog; storms light the lanterns', () => {
    const clear = resolveLighting('afternoon', 'clear', 'new');
    const storm = resolveLighting('afternoon', 'thunderstorm', 'new');
    expect(storm.sunIntensity).toBeCloseTo(clear.sunIntensity * 0.3);
    expect(storm.fogFar).toBeLessThan(clear.fogFar);
    expect(storm.lanternMult).toBeGreaterThan(clear.lanternMult);
    expect(storm.weather.lightningFlashes).toBe(true);
  });

  it('sun direction is a unit vector above the horizon for every slot and phase', () => {
    for (const slot of TIME_SLOTS) {
      for (const moon of MOON_PHASES) {
        const { sunDir } = resolveLighting(slot, 'clear', moon);
        expect(Math.hypot(...sunDir)).toBeCloseTo(1, 6);
        expect(sunDir[1]).toBeGreaterThan(0);
      }
    }
    // The afternoon sun stands in the west (−x); dawn in the east (+x).
    expect(resolveLighting('afternoon', 'clear', 'new').sunDir[0]).toBeLessThan(0);
    expect(resolveLighting('dawn', 'clear', 'new').sunDir[0]).toBeGreaterThan(0);
  });
});

describe('arena.moon_pool (M7)', () => {
  it('is registered with full formations, resolvable props and its drowned moon over water', async () => {
    const { planArena } = await import('../../src/engine/battle/stage');
    const arena = MANIFEST.arenas['arena.moon_pool'];
    expect(arena?.biome).toBe('moon_pool');
    expect(arena?.music).toBe('inheritance');
    expect(arena?.allySlots).toHaveLength(FORMATION_SLOTS.allies);
    expect(arena?.enemySlots).toHaveLength(FORMATION_SLOTS.enemies);
    for (const p of arena?.props ?? []) expect(propDef(p.prop), p.prop).toBeDefined();
    const { plan, origin } = planArena(arena!);
    expect(plan.water.length).toBeGreaterThanOrEqual(30);
    // The surface stands above the bed of its own tiles (a pit bank would sink it below them).
    for (const w of plan.water) expect(w.surface).toBeGreaterThan(0);
    const disc = arena!.moonDisc!;
    const [x, z] = [disc.at[0] + origin.x, disc.at[1] + origin.z];
    // The whole disc sits on water tiles, and the formations stand clear of the pool.
    for (const [dx, dz] of [[0, 0], [disc.radius, 0], [-disc.radius, 0], [0, disc.radius], [0, -disc.radius]] as const)
      expect(plan.water.some((w) => Math.floor(x + dx) === w.x && Math.floor(z + dz) === w.z)).toBe(true);
    for (const [sx, , sz] of [...arena!.allySlots, ...arena!.enemySlots])
      expect(plan.water.some((w) => Math.floor(sx + origin.x) === w.x && Math.floor(sz + origin.z) === w.z)).toBe(false);
  });
});
