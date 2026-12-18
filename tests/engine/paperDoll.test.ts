/**
 * The paper-doll toolkit (engine/assets/sprites/paperDoll.ts, docs/02 §6).
 */
import { describe, expect, it } from 'vitest';
import { backView, ERASE, frame, mirror, overlay, variant, withBackViews } from '../../src/engine/assets/sprites/paperDoll';
import { OUTER_DISCIPLE } from '../../src/engine/assets/sprites/outerDisciple';

describe('paper doll', () => {
  it('frame pads transparent rows at the bottom and never trims', () => {
    expect(frame(['ab'], 3, 2)).toEqual(['ab', '..', '..']);
    expect(frame(['a', 'b', 'c'], 2, 1)).toHaveLength(3);
  });

  it('mirror reverses rows; overlay stamps, skips "." and clips', () => {
    expect(mirror(['ab.', 'c..'])).toEqual(['.ba', '..c']);
    expect(overlay(['....', '....'], ['x.y', 'zz'], 2, 1)).toEqual(['....', '..x.']);
    expect(overlay(['abcd'], [`.${ERASE}`], 0, 0)).toEqual(['a.cd']);
    expect(overlay(['abcd'], ['xy'], -1, 0)).toEqual(['ybcd']);
  });

  it('backView turns the face to hair above the collar and hides the collar below it', () => {
    const f = ['.ses.', '.oSo.', 'rwwr.', '.ss..'];
    expect(backView(f)).toEqual(['.hhh.', '.oho.', '.rrrr', '..ss.']);
    expect(backView(['m....', 'w....'], { m: 'h' })).toEqual(['....h', '....r']);
  });

  it('withBackViews derives idle_n and walk_n only when their sources exist', () => {
    const out = withBackViews({ idle: [['w']], meditate: [['w']] });
    expect(Object.keys(out)).toEqual(['idle', 'meditate', 'idle_n']);
  });

  it('variant stamps head layers with the bob, recolours after deriving back views', () => {
    const v = variant(OUTER_DISCIPLE, {
      id: 'sprite.test_variant',
      remap: { r: 'v' },
      palette: { v: '#112233', X: '#445566' },
      layers: [{ x: 8, y: 1, rows: ['X'] }],
    });
    expect(v.palette['v']).toBe('#112233');
    const [a, b] = v.frames['idle'] ?? [];
    expect(a?.[1]?.[8]).toBe('X');
    expect(b?.[2]?.[8]).toBe('X'); // breathing frame sits a pixel lower
    for (const fs of Object.values(v.frames)) for (const f of fs) expect(f.join('')).not.toMatch(/r/);
  });
});
