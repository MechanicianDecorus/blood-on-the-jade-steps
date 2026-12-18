/**
 * @module ui/minigames/PillRefiningView
 * The Cauldron 炼丹 (docs/04 §4.3) on a canvas: a bronze ding over a fire that
 * follows the heat gauge, the gauge with the phase's band and the blowout line,
 * the phase track with each phase's herb and how its drop went, and the drop
 * prompt while the window is open. Tells are only what the disciple perceives
 * (perceiveMinigame.ts): ash-grey smoke for a sensed heavy-metal herb, a
 * gauge that sticks after a rotten binder (named only when suspected).
 */
import type { PerceivedPillRefining } from '../../core/scrutiny/perceiveMinigame.ts';
import { gameContent } from '../store.ts';
import { INK, rgba, SERIF } from './ink.ts';
import { useCanvas } from './useCanvas.ts';

export const PILL_W = 640;
export const PILL_H = 440;
const HEAT_MAX = 1000;
const GAUGE = { x: 520, y: 78, w: 40, h: 292 };
const TRACK = { x: 24, y: 24, w: 440, h: 42 };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const DROP_MARK = { none: '', pending: '•', ok: '✓', wasted: '✗', missed: '✗' } as const;
const DROP_INK = { none: INK.dim, pending: INK.paper, ok: INK.jade, wasted: INK.vermilion, missed: INK.vermilion } as const;

const herbName = (item: string): string => gameContent.items.find(item as never)?.name ?? item;

function drawCauldron(ctx: CanvasRenderingContext2D, v: PerceivedPillRefining, cx: number, cy: number): void {
  const heat = Math.min(1, v.gauge / HEAT_MAX);
  const t = v.tick;
  // Fire.
  const glow = ctx.createRadialGradient(cx, cy + 92, 6, cx, cy + 92, 150);
  glow.addColorStop(0, rgba(INK.ember, 0.18 + 0.5 * heat));
  glow.addColorStop(1, rgba(INK.ember, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(cx - 170, cy - 20, 340, 260);
  for (let i = 0; i < 9; i++) {
    const fx = cx - 64 + i * 16;
    const flick = 0.75 + 0.25 * Math.sin(t * 0.31 + i * 1.7) + 0.1 * Math.sin(t * 0.83 + i);
    const fh = (18 + 70 * heat) * flick * (1 - Math.abs(i - 4) / 7);
    const g = ctx.createLinearGradient(0, cy + 128, 0, cy + 128 - fh);
    g.addColorStop(0, heat > 0.75 ? '#fff4c2' : '#ffd27a');
    g.addColorStop(0.5, INK.ember);
    g.addColorStop(1, rgba(INK.vermilion, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(fx - 9, cy + 128);
    ctx.quadraticCurveTo(fx - 7, cy + 128 - fh * 0.6, fx + Math.sin(t * 0.2 + i) * 3, cy + 128 - fh);
    ctx.quadraticCurveTo(fx + 7, cy + 128 - fh * 0.6, fx + 9, cy + 128);
    ctx.fill();
  }
  // Legs.
  ctx.fillStyle = '#4a3720';
  for (const dx of [-62, 0, 62]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx - 7, cy + 60);
    ctx.lineTo(cx + dx + 7, cy + 60);
    ctx.lineTo(cx + dx + 4, cy + 120);
    ctx.lineTo(cx + dx - 4, cy + 120);
    ctx.fill();
  }
  // Body.
  const bronze = ctx.createLinearGradient(cx - 90, 0, cx + 90, 0);
  bronze.addColorStop(0, '#5b4325');
  bronze.addColorStop(0.45, '#a8834a');
  bronze.addColorStop(0.6, '#c49a58');
  bronze.addColorStop(1, '#4b371f');
  ctx.fillStyle = bronze;
  ctx.beginPath();
  ctx.moveTo(cx - 92, cy - 20);
  ctx.bezierCurveTo(cx - 96, cy + 52, cx - 60, cy + 78, cx, cy + 78);
  ctx.bezierCurveTo(cx + 60, cy + 78, cx + 96, cy + 52, cx + 92, cy - 20);
  ctx.closePath();
  ctx.fill();
  // Heat reddens the belly.
  ctx.fillStyle = rgba(INK.vermilion, 0.45 * Math.max(0, heat - 0.45));
  ctx.fill();
  ctx.strokeStyle = '#2e2214';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Taotie band and rim.
  ctx.strokeStyle = rgba('#2e2214', 0.8);
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 7; k++) {
    const bx = cx - 66 + k * 22;
    ctx.beginPath();
    ctx.arc(bx, cy + 12, 6, Math.PI, 0);
    ctx.stroke();
  }
  ctx.fillStyle = '#c9a466';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 20, 96, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b130b';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 20, 84, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.strokeStyle = '#a8834a';
  ctx.lineWidth = 7;
  for (const dx of [-64, 64]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx - 12, cy - 26);
    ctx.lineTo(cx + dx - 12, cy - 52);
    ctx.lineTo(cx + dx + 12, cy - 52);
    ctx.lineTo(cx + dx + 12, cy - 26);
    ctx.stroke();
  }
  ctx.fillStyle = rgba('#2e2214', 0.9);
  ctx.font = `600 22px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('丹', cx, cy + 50);
  // Smoke after a drop: clean wisps, or ash for a sensed heavy metal.
  if (v.smoke !== 'none') {
    const ash = v.smoke === 'ash';
    for (let i = 0; i < 6; i++) {
      const rise = ((t * 0.9 + i * 23) % 120) / 120;
      const sx = cx - 30 + i * 12 + Math.sin(t * 0.05 + i) * 10 * rise;
      const sy = cy - 30 - rise * 120;
      ctx.fillStyle = ash ? rgba('#5d5852', 0.55 * (1 - rise)) : rgba('#f4efe4', 0.35 * (1 - rise));
      ctx.beginPath();
      ctx.arc(sx, sy, 10 + rise * 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGaugeColumn(ctx: CanvasRenderingContext2D, v: PerceivedPillRefining): void {
  const { x, y, w, h } = GAUGE;
  const hy = (heat: number) => y + h - (Math.min(HEAT_MAX, Math.max(0, heat)) / HEAT_MAX) * h;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  const heatGrad = ctx.createLinearGradient(0, y + h, 0, y);
  heatGrad.addColorStop(0, rgba(INK.ember, 0.15));
  heatGrad.addColorStop(1, rgba(INK.vermilion, 0.4));
  ctx.fillStyle = heatGrad;
  ctx.fillRect(x + 3, hy(v.gauge), w - 6, y + h - hy(v.gauge) - 2);
  const phase = v.phases[v.phase];
  if (phase) {
    ctx.fillStyle = rgba(INK.jade, 0.35);
    ctx.fillRect(x - 6, hy(phase.band[1]), w + 12, hy(phase.band[0]) - hy(phase.band[1]));
    ctx.strokeStyle = INK.jade;
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 6, hy(phase.band[1]), w + 12, hy(phase.band[0]) - hy(phase.band[1]));
  }
  ctx.strokeStyle = INK.vermilion;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(x - 10, hy(v.blowoutHeat));
  ctx.lineTo(x + w + 10, hy(v.blowoutHeat));
  ctx.stroke();
  ctx.setLineDash([]);
  // Needle.
  const ny = hy(v.gauge);
  ctx.fillStyle = INK.gold;
  ctx.beginPath();
  ctx.moveTo(x - 14, ny - 7);
  ctx.lineTo(x - 2, ny);
  ctx.lineTo(x - 14, ny + 7);
  ctx.fill();
  ctx.fillStyle = INK.paper;
  ctx.font = `600 14px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('火候', x + w / 2, y - 28);
  ctx.fillStyle = INK.dim;
  ctx.font = `11px ${SERIF}`;
  ctx.fillText(`Heat ${Math.round(v.gauge)}`, x + w / 2, y - 12);
  ctx.fillStyle = INK.vermilion;
  ctx.textAlign = 'left';
  ctx.fillText('blowout', x + w + 12, hy(v.blowoutHeat) + 4);
  if (v.gaugeStuck) {
    ctx.fillStyle = INK.ember;
    ctx.textAlign = 'center';
    ctx.fillText('the needle sticks…', x + w / 2, y + h + 18);
  }
}

/** `text`, cut with an ellipsis to fit `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > width) cut = cut.slice(0, -1);
  return `${cut}…`;
}

function draw(ctx: CanvasRenderingContext2D, v: PerceivedPillRefining): void {
  // Phase track.
  const total = v.phases.reduce((n, p) => n + p.durationTicks, 0) || 1;
  let px = TRACK.x;
  v.phases.forEach((p, i) => {
    const w = (p.durationTicks / total) * TRACK.w;
    const now = i === v.phase;
    ctx.fillStyle = now ? rgba(INK.gold, 0.22) : i < v.phase ? rgba(INK.paper, 0.08) : 'rgba(0, 0, 0, 0.35)';
    ctx.strokeStyle = now ? INK.gold : rgba(INK.gold, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px + 1, TRACK.y, w - 2, TRACK.h, 4);
    ctx.fill();
    ctx.stroke();
    if (now) {
      ctx.fillStyle = rgba(INK.gold, 0.35);
      ctx.fillRect(px + 1, TRACK.y, (w - 2) * Math.min(1, v.phaseTick / p.durationTicks), TRACK.h);
    }
    ctx.fillStyle = INK.paper;
    ctx.font = `600 12px ${SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${ROMAN[i] ?? i + 1}  ${p.band[0]}–${p.band[1]}`, px + 8, TRACK.y + 17);
    const drop = v.drops[i] ?? 'none';
    if (p.dropHerb !== null) {
      const herb = v.herbs[p.dropHerb];
      ctx.fillStyle = DROP_INK[drop];
      ctx.font = `11px ${SERIF}`;
      ctx.fillText(fit(ctx, `${DROP_MARK[drop]} ${herb ? herbName(herb.item) : 'herb'}`, w - 16), px + 8, TRACK.y + 33);
    }
    px += w;
  });

  drawCauldron(ctx, v, 236, 206);
  drawGaugeColumn(ctx, v);

  // The drop prompt.
  const phase = v.phases[v.phase];
  if (v.dropWindowLeft !== null && phase && phase.dropHerb !== null) {
    const herb = v.herbs[phase.dropHerb];
    const pulse = 0.65 + 0.35 * Math.sin(v.tick * 0.25);
    ctx.fillStyle = rgba(INK.jade, 0.16 + 0.14 * pulse);
    ctx.strokeStyle = INK.jade;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(60, 360, 352, 40, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK.paper;
    ctx.font = `600 15px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(`Drop the ${herb ? herbName(herb.item) : 'herb'} now — Enter`, 236, 385);
    ctx.fillStyle = INK.jade;
    ctx.fillRect(66, 395, 340 * Math.min(1, v.dropWindowLeft / Math.max(1, v.dropWindowTicks)), 3);
  }

  // Dross.
  ctx.fillStyle = INK.dim;
  ctx.font = `11px ${SERIF}`;
  ctx.textAlign = 'left';
  ctx.fillText('渣 Dross', 24, 424);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fillRect(84, 416, 200, 8);
  ctx.fillStyle = v.dross > 0.6 ? INK.vermilion : INK.ash;
  ctx.fillRect(84, 416, 200 * v.dross, 8);

  if (v.blowout) {
    const g = ctx.createRadialGradient(236, 200, 20, 236, 200, 360);
    g.addColorStop(0, 'rgba(255, 210, 120, 0.85)');
    g.addColorStop(0.35, 'rgba(240, 120, 40, 0.55)');
    g.addColorStop(1, 'rgba(120, 20, 10, 0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, PILL_W, PILL_H);
    ctx.fillStyle = INK.night;
    ctx.font = `600 26px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('The cauldron blows out!', PILL_W / 2, 214);
  }
}

export function PillRefiningView({ view }: { view: PerceivedPillRefining }) {
  const ref = useCanvas(PILL_W, PILL_H, (ctx) => draw(ctx, view), [view]);
  return <canvas ref={ref} style={{ width: PILL_W, height: PILL_H }} data-testid="minigame-canvas" aria-label="The cauldron: keep the heat in the band" />;
}
