/**
 * @module ui/minigames/useCanvas
 * A crisp 2D canvas of a fixed logical size: the backing store follows the
 * device pixel ratio and `draw` runs whenever its inputs change.
 */
import { useEffect, useRef } from 'react';

export function useCanvas(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, deps: readonly unknown[]) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
    if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr);
    if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    draw(ctx);
  }, deps);
  return ref;
}
