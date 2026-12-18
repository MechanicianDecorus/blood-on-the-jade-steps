/**
 * @module ui/minigames/BodyTemperingView
 * Martial Forms 锻体 (docs/04 §4.2) on a canvas: form glyphs scroll toward the
 * strike line (taps 击, holds 持 with their length), the perfect and good
 * windows glow around it, and while a hold is kept the tension needle drifts
 * between the tear zones. Torn muscles mark the 裂 slots. Animation follows
 * the session's tick.
 */
import type { PerceivedBodyTempering } from '../../core/scrutiny/perceiveMinigame.ts';
import { INK, rgba, SERIF } from './ink.ts';
import { useCanvas } from './useCanvas.ts';

export const TEMPER_W = 640;
export const TEMPER_H = 440;
const LANE = { y: 104, h: 96 };
const STRIKE_X = 132;
const SPEED = 3;
const FEEDBACK_TICKS = 30;

const JUDGEMENT_INK = { pending: INK.paper, perfect: INK.gold, good: INK.jade, miss: INK.vermilion } as const;
const JUDGEMENT_TEXT = { perfect: 'Perfect 妙', good: 'Good 善', miss: 'Miss 失' } as const;

function draw(ctx: CanvasRenderingContext2D, v: PerceivedBodyTempering): void {
  const cy = LANE.y + LANE.h / 2;
  const px = (t: number) => STRIKE_X + (t - v.tick) * SPEED;

  // The rule and the lane.
  ctx.textAlign = 'center';
  ctx.fillStyle = INK.dim;
  ctx.font = `13px ${SERIF}`;
  ctx.fillText('Strike 击 on the beat  ·  hold 持 to its end  ·  keep the needle off the tear', 320, 50);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.roundRect(20, LANE.y, 600, LANE.h, 8);
  ctx.fill();
  ctx.strokeStyle = rgba(INK.gold, 0.35);
  ctx.lineWidth = 1;
  ctx.stroke();
  // Beat ticks on the lane.
  ctx.strokeStyle = rgba(INK.paper, 0.06);
  for (const p of v.prompts) {
    const X = px(p.tick);
    if (X < 20 || X > 620) continue;
    ctx.beginPath();
    ctx.moveTo(X, LANE.y + 6);
    ctx.lineTo(X, LANE.y + LANE.h - 6);
    ctx.stroke();
  }
  // Windows around the strike line.
  ctx.fillStyle = rgba(INK.jade, 0.14);
  ctx.fillRect(STRIKE_X - v.goodWindow * SPEED, LANE.y + 2, 2 * v.goodWindow * SPEED, LANE.h - 4);
  ctx.fillStyle = rgba(INK.gold, 0.22);
  ctx.fillRect(STRIKE_X - v.perfectWindow * SPEED, LANE.y + 2, 2 * v.perfectWindow * SPEED, LANE.h - 4);
  ctx.strokeStyle = INK.gold;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(STRIKE_X, LANE.y - 10);
  ctx.lineTo(STRIKE_X, LANE.y + LANE.h + 10);
  ctx.stroke();

  // Prompts (far ones first so near ones draw on top).
  ctx.save();
  ctx.beginPath();
  ctx.rect(20, LANE.y - 30, 600, LANE.h + 60);
  ctx.clip();
  for (let i = v.prompts.length - 1; i >= 0; i--) {
    const p = v.prompts[i];
    if (!p) continue;
    const x0 = px(p.tick);
    const x1 = px(p.end);
    if (x1 < 0 || x0 > 660) continue;
    const ink = JUDGEMENT_INK[p.judgement];
    const live = v.holding === i;
    if (p.kind === 'hold') {
      ctx.fillStyle = rgba(ink, live ? 0.55 : 0.25);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x0, cy - 17, Math.max(34, x1 - x0), 34, 17);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = p.judgement === 'pending' ? INK.night : ink;
    ctx.strokeStyle = ink;
    ctx.lineWidth = live ? 4 : 2.5;
    ctx.beginPath();
    ctx.arc(x0, cy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = p.judgement === 'pending' ? INK.paper : INK.night;
    ctx.font = `600 18px ${SERIF}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(p.kind === 'hold' ? '持' : '击', x0, cy + 1);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  // Judgement feedback.
  const lj = v.lastJudged;
  if (lj && lj.judgement !== 'pending' && v.tick - lj.tick < FEEDBACK_TICKS) {
    const a = 1 - (v.tick - lj.tick) / FEEDBACK_TICKS;
    ctx.fillStyle = rgba(JUDGEMENT_INK[lj.judgement], a);
    ctx.font = `600 18px ${SERIF}`;
    ctx.fillText(JUDGEMENT_TEXT[lj.judgement], STRIKE_X, LANE.y - 18 - 8 * (1 - a));
  }

  // ── Tension ──────────────────────────────────────────────────────────────
  const tx = 140;
  const tw = 360;
  const ty = 290;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.roundRect(tx, ty, tw, 22, 11);
  ctx.fill();
  const zone = tw * 0.12;
  ctx.fillStyle = rgba(INK.vermilion, 0.45);
  ctx.fillRect(tx + 4, ty + 4, zone, 14);
  ctx.fillRect(tx + tw - 4 - zone, ty + 4, zone, 14);
  ctx.fillStyle = rgba(INK.jade, 0.2);
  ctx.fillRect(tx + tw / 2 - tw * 0.18, ty + 4, tw * 0.36, 14);
  const t = v.tension ?? 0;
  const nx = tx + tw / 2 + (t * (tw - 16)) / 2;
  ctx.strokeStyle = v.tension === null ? rgba(INK.paper, 0.3) : Math.abs(t) > 0.76 ? INK.vermilion : INK.paper;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(nx, ty - 6);
  ctx.lineTo(nx, ty + 28);
  ctx.stroke();
  ctx.fillStyle = INK.paper;
  ctx.font = `600 14px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('劲 Tension', tx + tw / 2, ty - 12);
  ctx.fillStyle = INK.dim;
  ctx.font = `11px ${SERIF}`;
  ctx.fillText(v.tension === null ? 'steady — no form is held' : 'hold ← → against the drift', tx + tw / 2, ty + 44);
  ctx.fillText('tear', tx + zone / 2 + 4, ty + 44);
  ctx.fillText('tear', tx + tw - zone / 2 - 4, ty + 44);

  // ── Tears ────────────────────────────────────────────────────────────────
  for (let i = 0; i < 2; i++) {
    const X = 560 + i * 40;
    ctx.strokeStyle = i < v.tears ? INK.vermilion : rgba(INK.paper, 0.25);
    ctx.fillStyle = i < v.tears ? rgba(INK.vermilion, 0.35) : 'transparent';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(X - 15, 280, 30, 30, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = i < v.tears ? INK.paper : rgba(INK.paper, 0.25);
    ctx.font = `600 16px ${SERIF}`;
    ctx.fillText('裂', X, 301);
  }
  ctx.fillStyle = INK.dim;
  ctx.font = `11px ${SERIF}`;
  ctx.fillText('Tears', 580, 326);

  // ── Tally and progress ───────────────────────────────────────────────────
  const n = { perfect: 0, good: 0, miss: 0 };
  for (const p of v.prompts) if (p.judgement !== 'pending') n[p.judgement]++;
  ctx.textAlign = 'left';
  ctx.font = `13px ${SERIF}`;
  let lx = 24;
  for (const k of ['perfect', 'good', 'miss'] as const) {
    ctx.fillStyle = JUDGEMENT_INK[k];
    const label = `${JUDGEMENT_TEXT[k]} ${n[k]}`;
    ctx.fillText(label, lx, 380);
    lx += ctx.measureText(label).width + 22;
  }
  ctx.fillStyle = INK.dim;
  ctx.textAlign = 'right';
  ctx.fillText(`${v.prompts.length} forms`, 616, 380);
  ctx.fillStyle = rgba(INK.paper, 0.15);
  ctx.fillRect(24, 396, 592, 3);
  ctx.fillStyle = INK.gold;
  ctx.fillRect(24, 396, 592 * Math.min(1, v.tick / Math.max(1, v.endTick)), 3);
}

export function BodyTemperingView({ view }: { view: PerceivedBodyTempering }) {
  const ref = useCanvas(TEMPER_W, TEMPER_H, (ctx) => draw(ctx, view), [view]);
  return <canvas ref={ref} style={{ width: TEMPER_W, height: TEMPER_H }} data-testid="minigame-canvas" aria-label="Martial forms: strike on the beat" />;
}
