/**
 * Diorama URL parameters (docs/08 M2): scripted checks and screenshots pick a
 * scene, zone, tile, slot and weather; bad values fall back, never throw.
 */
import { describe, expect, it } from 'vitest';
import { readSceneParams } from '../../src/ui/sceneParams';

describe('readSceneParams', () => {
  it('defaults to the title card, unfrozen and unmuted', () => {
    expect(readSceneParams('')).toEqual({
      scene: 'title',
      encounter: null,
      shot: null,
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
      encounter: null,
      shot: null,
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
  });
});
