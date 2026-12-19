/**
 * Arena and zone light bends (docs/02 §3.4): an arena may turn the sun, thin
 * the fog and lift the colour; a zone may lean the hemisphere fill toward its
 * lanterns' colour at night (the Black Market), never adding a light.
 */
import { describe, expect, it } from 'vitest';
import { ARENAS } from '../../src/engine/assets/arenas';
import { resolveLighting, ZONE_LIGHTING } from '../../src/engine/assets/lighting';
import { MAX_LANTERN_LIGHTS } from '../../src/engine/diorama/Lighting';

describe('light bends', () => {
  it('the Jade Summit pushes the fog back and lifts the colour of a clear afternoon', () => {
    const summit = ARENAS['arena.jade_summit']!.lighting;
    const plain = resolveLighting('afternoon', 'clear', 'full');
    const bent = resolveLighting('afternoon', 'clear', 'full', summit);
    expect(bent.fogFar).toBeGreaterThan(plain.fogFar);
    expect(bent.saturation).toBeGreaterThan(plain.saturation);
    expect(bent.sunDir[1]).toBeGreaterThan(plain.sunDir[1]);
  });

  it('the Black Market glows warm only through its fill, within the six-lantern budget', () => {
    const bend = ZONE_LIGHTING['zone.black_market'];
    expect(bend?.glow).toBeDefined();
    expect(resolveLighting('night', 'clear', 'new', bend).glow).toEqual(bend?.glow);
    expect(resolveLighting('night', 'clear', 'new').glow).toBeNull();
    expect(MAX_LANTERN_LIGHTS).toBe(6);
  });
});
