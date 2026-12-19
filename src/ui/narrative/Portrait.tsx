/**
 * @module ui/narrative/Portrait
 * A speaker's portrait (docs/02 §7, docs/08 M6): the bust of their TAPA sprite,
 * head and shoulders of the first idle frame, cropped to its opaque pixels and
 * drawn crisp at a whole-number scale on a small canvas. No art is fetched;
 * the sprite is the portrait.
 */
import { useEffect, useRef } from 'react';
import type { SpriteId } from '../../core/schema/index.ts';
import { pixelArt } from '../../engine/assets/manifest.ts';

/** Rows of the frame that make the bust (head and torso down to the sash). */
const BUST_ROWS = 15;

export function Portrait({ sprite, scale = 5, className }: { sprite: SpriteId; scale?: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const art = pixelArt(sprite);
  const frame = art?.frames['idle']?.[0];
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !art || !frame) return;
    const rows = frame.slice(0, BUST_ROWS);
    let minX = art.width;
    let maxX = -1;
    rows.forEach((row) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== '.') {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
        }
      }
    });
    if (maxX < 0) return;
    const w = maxX - minX + 3;
    canvas.width = w * scale;
    canvas.height = rows.length * scale;
    const g = canvas.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, canvas.width, canvas.height);
    rows.forEach((row, y) => {
      for (let x = minX; x <= maxX; x++) {
        const key = row[x];
        const color = key && key !== '.' ? art.palette[key] : undefined;
        if (!color) continue;
        g.fillStyle = color;
        g.fillRect((x - minX + 1) * scale, y * scale, scale, scale);
      }
    });
  }, [art, frame, scale]);
  if (!art || !frame) return null;
  return <canvas ref={ref} className={className} aria-hidden data-testid="portrait" />;
}
