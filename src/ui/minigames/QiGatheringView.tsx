/**
 * @module ui/minigames/QiGatheringView
 * Respiration 吐纳 (docs/04 §4.1) on a canvas: the spirit vein swells and ebbs
 * as a breathing ring; below it the pulse scrolls past a "now" line with its
 * troughs (吸, inhale) and crests (呼, exhale) and their harmony bands; at the
 * side the lung meter with the Deep Draw threshold and the backlash gauge.
 * Everything drawn comes from the perceived session; animation follows the
 * session's own tick, so a frozen page and a screenshot agree.
 */
import type { PointerEvent } from 'react';
import type { PerceivedQiGathering } from '../../core/scrutiny/perceiveMinigame.ts';
import { minigameDriver } from '../store.ts';
import { drawGauge, INK, rgba, SERIF } from './ink.ts';
import { useCanvas } from './useCanvas.ts';

export const QI_W = 640;
export const QI_H = 440;
const STRIP = { x: 24, y: 300, w: 430, h: 104 };
const PAST = 90;
const FUTURE = 270;
const FEEDBACK_TICKS = 45;

type Ev = PerceivedQiGathering['events'][number];

/** The pulse curve between known turning points (cosine ease; presentation only). */
function curveAt(events: readonly Ev[], t: number): number {
  let prev: Ev | undefined;
  let next: Ev | undefined;
  for (const e of events) {
    if (e.tick <= t) prev = e;
    else {
      next = e;
      break;
    }
  }
  const v = (e: Ev | undefined) => (e?.kind === 'crest' ? 1 : -1);
  if (!prev && !next) return -1;
  if (!prev) return -1;
  if (!next) return v(prev);
  const f = (t - prev.tick) / Math.max(1, next.tick - prev.tick);
  return v(prev) + ((v(next) - v(prev)) * (1 - Math.cos(Math.PI * f))) / 2;
}

function draw(ctx: CanvasRenderingContext2D, v: PerceivedQiGathering): void {
  const deep = v.holding && v.fill > v.threshold;
  const swell = (v.wave + 1) / 2;
  const cx = 238;
  const cy = 150;

  // ── The vein ─────────────────────────────────────────────────────────────
  const halo = ctx.createRadialGradient(cx, cy, 10, cx, cy, 150);
  halo.addColorStop(0, rgba(deep ? INK.vermilion : INK.qi, 0.12 + 0.3 * swell));
  halo.addColorStop(1, rgba(INK.qi, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(cx - 160, cy - 150, 320, 300);
  for (let i = 3; i >= 1; i--) {
    ctx.strokeStyle = rgba(INK.qi, 0.08 * i);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 58 + i * 22 + swell * 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  const r = 52 + 46 * swell;
  ctx.strokeStyle = deep ? INK.vermilion : v.holding ? INK.gold : INK.qi;
  ctx.lineWidth = 3 + 3 * swell;
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 18 * swell;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // The breath inside the ring: how full the lungs are.
  const lung = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  lung.addColorStop(0, rgba(deep ? INK.vermilion : INK.gold, 0.1 + 0.45 * v.fill));
  lung.addColorStop(1, rgba(INK.gold, 0));
  ctx.fillStyle = lung;
  ctx.beginPath();
  ctx.arc(cx, cy, r * (0.35 + 0.6 * v.fill), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = INK.paper;
  ctx.font = `600 30px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(v.holding ? '吸' : '呼', cx, cy);
  ctx.textBaseline = 'alphabetic';
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = INK.dim;
  ctx.fillText(v.holding ? (deep ? 'Deep Draw — greed feeds backlash' : 'Inhaling') : 'Exhaling', cx, cy + 118);

  // Feedback on the last breath.
  const lb = v.lastBreath;
  if (lb && v.tick - lb.tick < FEEDBACK_TICKS) {
    const a = 1 - (v.tick - lb.tick) / FEEDBACK_TICKS;
    ctx.font = `600 16px ${SERIF}`;
    ctx.fillStyle = rgba(lb.harmonious ? INK.gold : INK.vermilion, a);
    ctx.fillText(lb.harmonious ? 'Harmonious 和' : 'Discordant 乱', cx, cy - 112 - 10 * (1 - a));
  }

  // ── The pulse strip ──────────────────────────────────────────────────────
  const { x, y, w, h } = STRIP;
  const span = PAST + FUTURE;
  const px = (t: number) => x + ((t - (v.tick - PAST)) / span) * w;
  const py = (val: number) => y + h / 2 - (val * (h - 24)) / 2;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.roundRect(x - 8, y - 8, w + 16, h + 16, 6);
  ctx.fill();
  ctx.lineWidth = 2;
  for (const [from, to, colour] of [
    [v.tick - PAST, v.tick, rgba(INK.qi, 0.35)],
    [v.tick, v.tick + FUTURE, INK.qi],
  ] as const) {
    ctx.strokeStyle = colour;
    ctx.beginPath();
    for (let t = from; t <= to; t += 2) {
      const X = px(t);
      const Y = py(curveAt(v.events, t));
      if (t === from) ctx.moveTo(X, Y);
      else ctx.lineTo(X, Y);
    }
    ctx.stroke();
  }
  for (const e of v.events) {
    if (e.tick < v.tick - PAST || e.tick > v.tick + FUTURE) continue;
    const X = px(e.tick);
    const Y = py(e.kind === 'crest' ? 1 : -1);
    const past = e.tick < v.tick - v.band;
    const colour = e.matched ? INK.gold : past ? INK.vermilion : INK.paper;
    // Harmony band.
    ctx.strokeStyle = rgba(colour, 0.5);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px(e.tick - v.band), Y);
    ctx.lineTo(px(e.tick + v.band), Y);
    ctx.stroke();
    ctx.fillStyle = e.matched ? INK.gold : INK.night;
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(X, Y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = e.matched ? INK.night : colour;
    ctx.font = `600 9px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(e.kind === 'crest' ? '呼' : '吸', X, Y + 3);
  }
  // Now.
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px(v.tick), y - 6);
  ctx.lineTo(px(v.tick), y + h + 6);
  ctx.stroke();
  ctx.fillStyle = INK.gold;
  ctx.beginPath();
  ctx.arc(px(v.tick), py(v.wave), 5, 0, Math.PI * 2);
  ctx.fill();
  // Session progress.
  ctx.fillStyle = rgba(INK.paper, 0.15);
  ctx.fillRect(x, y + h + 14, w, 3);
  ctx.fillStyle = INK.gold;
  ctx.fillRect(x, y + h + 14, w * Math.min(1, v.tick / Math.max(1, v.duration)), 3);

  // ── Gauges ───────────────────────────────────────────────────────────────
  drawGauge(ctx, { x: 500, y: 70, w: 34, h: 300, value: v.fill, color: INK.qi, label: 'Lungs', hanzi: '肺', marker: v.threshold });
  ctx.fillStyle = INK.vermilion;
  ctx.font = `10px ${SERIF}`;
  ctx.textAlign = 'left';
  ctx.fillText('Deep', 541, 70 + 298 - 296 * v.threshold - 2);
  ctx.fillText('Draw', 541, 70 + 298 - 296 * v.threshold + 10);
  drawGauge(ctx, { x: 580, y: 70, w: 34, h: 300, value: v.backlash, color: INK.vermilion, label: 'Backlash', hanzi: '反噬' });

  if (v.catastrophic) {
    ctx.fillStyle = 'rgba(120, 20, 10, 0.45)';
    ctx.fillRect(0, 0, QI_W, QI_H);
    ctx.fillStyle = INK.paper;
    ctx.font = `600 24px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('Backlash! The qi turns on you.', QI_W / 2, QI_H / 2);
  }
}

export function QiGatheringView({ view, active }: { view: PerceivedQiGathering; active: boolean }) {
  const ref = useCanvas(QI_W, QI_H, (ctx) => draw(ctx, view), [view]);
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    minigameDriver.getState().press('breath');
  };
  const up = () => minigameDriver.getState().release('breath');
  return (
    <canvas
      ref={ref}
      style={{ width: QI_W, height: QI_H, touchAction: 'none' }}
      data-testid="minigame-canvas"
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
      aria-label="The spirit vein: hold to inhale, let go to exhale"
    />
  );
}
