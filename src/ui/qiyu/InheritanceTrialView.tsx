/**
 * @module ui/qiyu/InheritanceTrialView
 * The Mirror of the Drowned Moon (docs/04 §8.3, docs/08 M7), drawn from the
 * perceived trial only (core/qiyu/trial.ts `perceiveTrial`): the sinking moon
 * and its moonlight meter, the saint's ink stroke on the water with the mirror
 * rule beside it, the answer window, the preview slot (the ballad's gift), the
 * tolerance seals and the seven stroke beads. The sim runs at 60 Hz in the
 * minigame driver; this view only draws what it is given.
 */
import type { PerceivedSession } from '../../core/scrutiny/perceiveMinigame.ts';
import { STROKE_GLYPHS, type StrokeResult, type TrialDirection } from '../../core/qiyu/trial.ts';
import styles from './Qiyu.module.css';

type TrialView = Extract<PerceivedSession, { kind: 'inheritance_trial' }>;

/** The session header the trial shows in the minigame panel (it has no daily MinigameDef). */
export const TRIAL_HEAD = {
  name: 'The Mirror of the Drowned Moon',
  hanzi: '镜月',
  description: 'Answer each stroke as the water would write it: left and right reversed, up and down unchanged.',
} as const;

/** The ballad's line, shown in the preview slot once Auntie Rong's song is known. */
const BALLAD = 'Mirror the moon, mirror the blade';

const W = 640;
const H = 440;
const WATER = 168;

/** A tapered brush stroke for each direction, drawn in a 120 × 120 box centred on 0,0. */
const BRUSH: Readonly<Record<TrialDirection, string>> = {
  right: 'M -52 4 Q -50 -8 -36 -6 L 40 -4 Q 56 -4 54 6 Q 50 12 38 8 L -38 10 Q -52 14 -52 4 Z',
  down: 'M -4 -54 Q 8 -56 8 -40 L 6 40 Q 6 56 -2 54 Q -10 50 -8 38 L -10 -40 Q -12 -52 -4 -54 Z',
  left: 'M 30 -50 Q 40 -46 34 -36 Q 6 12 -38 44 Q -48 50 -50 42 Q -48 36 -40 32 Q 0 4 22 -44 Q 24 -52 30 -50 Z',
  up: 'M -44 40 Q -48 30 -38 28 L 40 -36 Q 50 -44 52 -36 Q 52 -30 44 -26 L -30 44 Q -40 50 -44 40 Z',
};

const RESULT_TITLE: Readonly<Record<StrokeResult, string>> = {
  clean: 'answered clean',
  miss: 'the window closed',
  wrong: 'a wrong stroke',
  unmirrored: 'answered as shown, not as reflected',
};

function Brush({
  dir,
  x,
  y,
  scale,
  done,
  tone,
}: {
  dir: TrialDirection;
  x: number;
  y: number;
  scale: number;
  done: boolean;
  tone: 'ink' | 'ghost';
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      className={tone === 'ghost' ? styles.ghostStroke : done ? styles.doneStroke : styles.inkStroke}
    >
      <path d={BRUSH[dir]} />
    </g>
  );
}

const CAPTION: Readonly<Record<TrialView['phase'], string>> = {
  still: 'The pool is still. Press Space to look into it.',
  show: 'Watch the reflection write…',
  answer: 'Answer as the water would.',
  ripple: 'The water settles…',
  passed: 'The moon rests on the water. The saint bows.',
  failed: 'The water darkens.',
  abandoned: 'You rise from the water’s edge.',
};

export function InheritanceTrialView({ view }: { view: TrialView }) {
  const light = view.moonlightMax > 0 ? view.moonlight / view.moonlightMax : 0;
  const strokes = view.current ?? [];
  const double = strokes.length > 1;
  const span = double ? 76 : 0;
  const windowLeft =
    view.phase === 'answer'
      ? Math.max(0, 1 - view.phaseTick / view.windowTicks)
      : view.phase === 'show'
        ? view.phaseTick / view.showTicks
        : 0;
  const moonY = 70 + (1 - light) * 70;
  const seals = Array.from({ length: view.tolerance }, (_, i) => i < view.mistakes);
  return (
    <div
      className={styles.trial}
      data-testid="trial"
      data-phase={view.phase}
      data-stroke={view.stroke}
      data-mistakes={view.mistakes}
    >
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label="The moon pool">
        <defs>
          <radialGradient id="trial-moon" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fbf3da" />
            <stop offset="70%" stopColor="#e9dcb6" />
            <stop offset="100%" stopColor="#c9b98f" />
          </radialGradient>
          <linearGradient id="trial-water" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#14202c" />
            <stop offset="100%" stopColor="#070b11" />
          </linearGradient>
        </defs>
        <rect width={W} height={WATER} fill="#0d0c14" />
        <circle cx={W / 2} cy={moonY} r={30} fill="url(#trial-moon)" opacity={0.35 + 0.65 * light} />
        <rect y={WATER} width={W} height={H - WATER} fill="url(#trial-water)" />
        {/* The drowned moon: the reflection, offset and wavering as on the ninth landing, clear of the strokes. */}
        <ellipse
          cx={W / 2 + 118}
          cy={WATER + 22 + (WATER - moonY) * 0.15}
          rx={30}
          ry={9}
          fill="#efe3bf"
          opacity={0.12 + 0.3 * light}
          className={styles.drownedMoon}
        />
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M ${60 + i * 20} ${WATER + 30 + i * 52} q 130 -8 260 0 t 260 0`}
            className={styles.ripple}
          />
        ))}
        <line x1={W / 2} y1={WATER + 10} x2={W / 2} y2={H - 18} className={styles.axis} />
        {strokes.map((d, i) => (
          <Brush
            key={i}
            dir={d}
            x={W / 2 - span / 2 + i * span}
            y={WATER + 120}
            scale={double ? 0.72 : 0.95}
            done={i < view.entered}
            tone="ink"
          />
        ))}
        {strokes.length > 0 && (
          <text x={W / 2} y={WATER + 212} className={styles.strokeName} textAnchor="middle">
            {strokes.map((d) => STROKE_GLYPHS[d]).join(' · ')}
            {double ? '  (double)' : ''}
          </text>
        )}
      </svg>

      <div
        className={styles.moonMeter}
        data-testid="trial-moonlight"
        title="Moonlight left: the trial fails when the moon sets"
      >
        <span>Moonlight</span>
        <div className={styles.meterTrack}>
          <div className={styles.meterFill} style={{ width: `${light * 100}%` }} />
        </div>
        <strong>{Math.ceil(view.moonlight / 60)}s</strong>
      </div>

      <div className={styles.mirrorRule} title="The mirror rule">
        <span className={styles.ruleHanzi}>镜</span>
        <span>← ⇄ →</span>
        <span>↑ ↓ stay</span>
      </div>

      <div className={styles.windowBar} data-phase={view.phase} aria-hidden>
        <div style={{ width: `${windowLeft * 100}%` }} />
      </div>

      <div
        className={styles.preview}
        data-testid="trial-preview"
        data-open={view.next !== null}
        data-ballad={view.preview > 0}
      >
        <span className={styles.previewLabel}>Next</span>
        {view.next ? (
          <svg viewBox="-70 -70 140 140" width={64} height={64} aria-label="the next stroke">
            {view.next.map((d, i) => (
              <Brush
                key={i}
                dir={d}
                x={(i - (view.next!.length - 1) / 2) * 52}
                y={0}
                scale={0.5}
                done={false}
                tone="ghost"
              />
            ))}
          </svg>
        ) : (
          <div className={styles.previewEmpty}>—</div>
        )}
        <small>{view.preview > 0 ? `“${BALLAD}”` : 'An unheard ballad would show it'}</small>
      </div>

      <div className={styles.seals} data-testid="trial-seals" title="Mistakes the saint forgives">
        {seals.map((spent, i) => (
          <span key={i} className={spent ? styles.sealSpent : styles.seal}>
            宽
          </span>
        ))}
        {seals.length === 0 && <small>No mistake is forgiven</small>}
      </div>

      <ol className={styles.beads} aria-label="Strokes">
        {Array.from({ length: view.strokes }, (_, i) => {
          const r = view.results[i];
          const state = r ?? (i === view.stroke && view.phase !== 'passed' && view.phase !== 'failed' ? 'now' : 'todo');
          return <li key={i} data-state={state} title={r ? RESULT_TITLE[r] : `stroke ${i + 1}`} />;
        })}
      </ol>

      <p className={styles.caption} data-testid="trial-caption">
        {view.failCause === 'moonlight'
          ? 'The moon has set.'
          : view.failCause === 'mistakes'
            ? 'Too many strokes went astray.'
            : CAPTION[view.phase]}
      </p>
    </div>
  );
}
