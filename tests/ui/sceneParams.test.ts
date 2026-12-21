/**
 * Diorama URL parameters (docs/08 M2–M4): scripted checks and screenshots pick a
 * scene, zone, tile, slot and weather, a battle or a minigame; bad values fall
 * back, never throw.
 */
import { describe, expect, it } from 'vitest';
import { readSceneParams } from '../../src/ui/sceneParams';

describe('readSceneParams', () => {
  it('defaults to the title card, unfrozen and unmuted', () => {
    expect(readSceneParams('')).toEqual({
      scene: 'title',
      minigame: null,
      tier: 1,
      encounter: null,
      shot: null,
      arena: null,
      zone: null,
      at: null,
      slot: null,
      weather: null,
      freeze: false,
      mute: false,
    });
  });

  it('reads a full diorama query', () => {
    expect(readSceneParams('?scene=diorama&zone=zone.outer_courtyard&at=24,8&slot=3&weather=mist&freeze=1')).toEqual({
      scene: 'diorama',
      minigame: null,
      tier: 1,
      encounter: null,
      shot: null,
      arena: null,
      zone: 'zone.outer_courtyard',
      at: { x: 24, y: 8 },
      slot: 3,
      weather: 'mist',
      freeze: true,
      mute: true,
    });
  });

  it('drops malformed values', () => {
    const p = readSceneParams('?scene=battle&at=4;5&slot=-2&weather=hail&freeze=yes&mute=1');
    expect(p).toMatchObject({ scene: 'title', at: null, slot: null, weather: null, freeze: false, mute: true });
    expect(readSceneParams('?slot=2.5').slot).toBeNull();
  });

  it('reads a battle-test query (M3) and drops unknown shots and malformed encounters', () => {
    expect(readSceneParams('?scene=battle-test&enc=enc.spar_zhao&shot=counter&freeze=1')).toMatchObject({
      scene: 'battle-test',
      encounter: 'enc.spar_zhao',
      shot: 'counter',
      freeze: true,
    });
    expect(readSceneParams('?scene=battle-test&enc=../x&shot=dolly')).toMatchObject({ scene: 'battle-test', encounter: null, shot: null });
    // M7: a dev arena override for screenshots, and the Wheel as a start scene.
    expect(readSceneParams('?scene=battle-test&arena=arena.moon_pool').arena).toBe('arena.moon_pool');
    expect(readSceneParams('?arena=../pool').arena).toBeNull();
    expect(readSceneParams('?scene=wheel').scene).toBe('wheel');
  });

  it('reads a minigame query (M4): kind and tier, else the title card', () => {
    expect(readSceneParams('?scene=minigame:pill_refining&tier=3&freeze=1')).toMatchObject({ scene: 'minigame', minigame: 'pill_refining', tier: 3, freeze: true });
    expect(readSceneParams('?scene=minigame:scripture_study')).toMatchObject({ scene: 'minigame', minigame: 'scripture_study', tier: 1 });
    expect(readSceneParams('?scene=minigame:inheritance_trial&tier=9')).toMatchObject({ scene: 'title', minigame: null, tier: 1 });
    expect(readSceneParams('?scene=minigame:qi_gathering&tier=0').tier).toBe(1);
  });
});
