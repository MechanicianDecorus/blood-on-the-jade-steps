/**
 * Milestone 0 smoke: every public barrel loads in plain Node, enums are
 * duplicate-free, and the constants the docs quote are the ones in code.
 */
import { describe, expect, it } from 'vitest';
import * as core from '../src/core';
import * as data from '../src/data';

const ENUM_TUPLES = {
  ELEMENTS: core.ELEMENTS,
  VARIANT_ELEMENTS: core.VARIANT_ELEMENTS,
  TIME_SLOTS: core.TIME_SLOTS,
  WEATHERS: core.WEATHERS,
  MOON_PHASES: core.MOON_PHASES,
  ATTRIBUTES: core.ATTRIBUTES,
  SKILLS: core.SKILLS,
  DERIVED_STATS: core.DERIVED_STATS,
  STANCES: core.STANCES,
  INTENT_CLASSES: core.INTENT_CLASSES,
  COUNTER_OUTCOMES: core.COUNTER_OUTCOMES,
  STATUS_IDS: core.STATUS_IDS,
  QUALITY_TIERS: core.QUALITY_TIERS,
  WEAPON_KINDS: core.WEAPON_KINDS,
  MINIGAME_KINDS: core.MINIGAME_KINDS,
  GRADES: core.GRADES,
  SETBACK_KINDS: core.SETBACK_KINDS,
  MERIDIANS: core.MERIDIANS,
  MERIDIAN_CONDITIONS: core.MERIDIAN_CONDITIONS,
  FACTIONS: core.FACTIONS,
  SCRUTINY_DOMAINS: core.SCRUTINY_DOMAINS,
  HIDDEN_FLAW_KINDS: core.HIDDEN_FLAW_KINDS,
  ROOT_GRADES: core.ROOT_GRADES,
  SLOT_ACTIVITIES: core.SLOT_ACTIVITIES,
  RUN_END_KINDS: core.RUN_END_KINDS,
  RNG_STREAMS: core.RNG_STREAMS,
  RIVAL_ACTIONS: core.RIVAL_ACTIONS,
  SABOTAGE_METHODS: core.SABOTAGE_METHODS,
  MINIGAME_PARAMS: core.MINIGAME_PARAMS,
} as const;

describe('milestone 0 smoke', () => {
  it('core API version is semver', () => {
    expect(core.CORE_API_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('every enum tuple is non-empty, snake_case and duplicate-free', () => {
    for (const [name, tuple] of Object.entries(ENUM_TUPLES)) {
      expect(tuple.length, name).toBeGreaterThan(0);
      expect(new Set(tuple).size, name).toBe(tuple.length);
      for (const v of tuple) expect(v, name).toMatch(/^[a-zA-Z][a-z0-9_]*$/);
    }
  });

  it('twelve meridians split six arm / six leg', () => {
    expect(core.MERIDIANS).toHaveLength(12);
    expect(core.ARM_MERIDIANS).toHaveLength(6);
    expect(core.LEG_MERIDIANS).toHaveLength(6);
  });

  it('design constants match the docs', () => {
    expect(core.INNER_SECT_SEATS).toBe(3);
    expect(core.ASSESSMENT_MIN_LAYER).toBe(4);
    expect(core.QI_DEVIATION_FATAL).toBe(4);
    expect(core.HEART_DEMON_MAX).toBe(5);
    expect(core.ECHO_CARRY_SLOTS).toBe(3);
    expect(core.ATTRIBUTE_BASE + core.ATTRIBUTE_POINTS / 2).toBeLessThanOrEqual(core.ATTRIBUTE_CREATION_MAX);
    expect(core.STORAGE_KEYS.run).not.toBe(core.STORAGE_KEYS.meta);
  });

  it('data registries load', () => {
    expect(data.roots.all.length).toBe(7);
    expect(data.stances.all.length).toBe(4);
    expect(data.realmLayers.length).toBe(9);
  });
});
