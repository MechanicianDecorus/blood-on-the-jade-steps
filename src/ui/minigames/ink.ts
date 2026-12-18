/**
 * @module ui/minigames/ink
 * The minigames' shared palette and canvas helpers (docs/02 §9: ink, lacquer,
 * gold leaf and vermilion over the HD-2D stage).
 */
export const INK = {
  night: '#0f0d14',
  lacquer: '#17131c',
  panel: '#211b27',
  paper: '#efe6cf',
  parchment: '#e6d8b4',
  ink: '#1d1a22',
  dim: '#8f8574',
  faint: 'rgba(239, 230, 207, 0.18)',
  gold: '#d9b45a',
  vermilion: '#c8432f',
  jade: '#6fbf9a',
  qi: '#8cc4e8',
  ember: '#f0903c',
  ash: '#8d8781',
} as const;

/** Grade colours (seal ink). */
export const GRADE_INK: Readonly<Record<string, string>> = { S: INK.gold, A: INK.jade, B: INK.qi, C: INK.paper, F: INK.vermilion };

export function rgba(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Rounded rectangle path. */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export const SERIF = "'Noto Serif SC', 'Songti SC', 'WenQuanYi Zen Hei', Georgia, serif";

/** A vertical gauge: label above, fill from the bottom, optional marker line. */
export function drawGauge(
  ctx: CanvasRenderingContext2D,
  o: { x: number; y: number; w: number; h: number; value: number; color: string; label: string; hanzi?: string; marker?: number; markerColor?: string },
): void {
  const v = Math.min(1, Math.max(0, o.value));
  ctx.save();
  roundRect(ctx, o.x, o.y, o.w, o.h, 4);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();
  ctx.strokeStyle = rgba(INK.gold, 0.45);
  ctx.lineWidth = 1;
  ctx.stroke();
  const fh = (o.h - 4) * v;
  const grad = ctx.createLinearGradient(0, o.y + o.h, 0, o.y);
  grad.addColorStop(0, rgba(o.color, 0.55));
  grad.addColorStop(1, o.color);
  ctx.fillStyle = grad;
  roundRect(ctx, o.x + 2, o.y + o.h - 2 - fh, o.w - 4, fh, 3);
  ctx.fill();
  if (o.marker !== undefined) {
    const my = o.y + o.h - 2 - (o.h - 4) * o.marker;
    ctx.strokeStyle = o.markerColor ?? INK.vermilion;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(o.x - 5, my);
    ctx.lineTo(o.x + o.w + 5, my);
    ctx.stroke();
  }
  ctx.fillStyle = INK.paper;
  ctx.font = `600 13px ${SERIF}`;
  ctx.textAlign = 'center';
  if (o.hanzi) ctx.fillText(o.hanzi, o.x + o.w / 2, o.y - 22);
  ctx.fillStyle = INK.dim;
  ctx.font = `11px ${SERIF}`;
  ctx.fillText(o.label, o.x + o.w / 2, o.y - 7);
  ctx.restore();
}
