/**
 * @module ui/minigames/MeridianCirculationView
 * The Small Heavenly Circuit 周天 (docs/04 §5.1) as an acupoint diagram (SVG):
 * the body in faint ink, channels coloured by the meridian they run along
 * (open, strained = fragile, fractured = impassable, worn out), blockages 塞
 * that the circuit must pass, the route traced in gold from the dantian 丹,
 * and the points the circuit can reach next. Click a point to extend the
 * circuit; Backspace takes a move back; Enter closes it.
 */
import { useEffect } from 'react';
import type { PerceivedMeridianCirculation } from '../../core/scrutiny/perceiveMinigame.ts';
import { minigameDriver } from '../store.ts';
import { INK } from './ink.ts';
import styles from './Board.module.css';

export const MERIDIAN_W = 640;
export const MERIDIAN_H = 440;
const X = (x: number) => 128 + x * 3.9;
const Y = (y: number) => 14 + y * 4.1;
const STRAINED = '#e3a548';

/** The figure: limbs as thick round strokes (body units, see BODY_ANCHORS). */
const LIMBS: readonly (readonly [number, number][])[] = [
  [
    [50, 13],
    [50, 66],
  ],
  [
    [33, 25],
    [67, 25],
  ],
  [
    [33, 25],
    [25, 41],
    [17, 54],
    [14, 66],
  ],
  [
    [67, 25],
    [75, 41],
    [83, 54],
    [86, 66],
  ],
  [
    [42, 66],
    [58, 66],
  ],
  [
    [44, 66],
    [40, 81],
    [39, 96],
  ],
  [
    [56, 66],
    [60, 81],
    [61, 96],
  ],
];

const name = (m: string): string => m.replace('_', ' ');

export function legalTargets(v: PerceivedMeridianCirculation): Set<number> {
  const out = new Set<number>();
  if (v.outcome !== 'open') return out;
  const end = v.route.at(-1) ?? 0;
  for (const e of v.edges) {
    if (e.impassable || e.uses >= e.capacity) continue;
    if (e.a === end) out.add(e.b);
    else if (e.b === end) out.add(e.a);
  }
  return out;
}

export function MeridianCirculationView({ view: v, frozen }: { view: PerceivedMeridianCirculation; frozen: boolean }) {
  const legal = legalTargets(v);
  const end = v.route.at(-1) ?? 0;
  const visited = new Set(v.route);
  const go = (to: number) => {
    if (legal.has(to)) minigameDriver.getState().move({ kind: 'route', from: end, to });
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Backspace' || e.code === 'KeyZ') {
        e.preventDefault();
        minigameDriver.getState().move({ kind: 'clear', cell: -1 });
      } else if (e.code === 'Enter') {
        e.preventDefault();
        minigameDriver.getState().move({ kind: 'submit' });
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const spare = v.moveLimit - v.moves;
  const blockages = v.nodes.filter((n) => n.blockage).length;
  const passed = v.nodes.filter((n, i) => n.blockage && visited.has(i)).length;

  return (
    <div className={styles.board}>
      <svg
        viewBox={`0 0 ${MERIDIAN_W} ${MERIDIAN_H}`}
        width={MERIDIAN_W}
        height={MERIDIAN_H}
        className={frozen ? styles.frozen : undefined}
        data-testid="minigame-board"
        role="group"
        aria-label="Acupoint diagram"
      >
        <defs>
          <radialGradient id="mc-aura" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor={INK.qi} stopOpacity={0.12} />
            <stop offset="100%" stopColor={INK.qi} stopOpacity={0} />
          </radialGradient>
        </defs>
        <rect x={120} y={0} width={400} height={MERIDIAN_H} fill="url(#mc-aura)" />
        <g stroke="rgba(239,230,207,0.09)" strokeWidth={26} strokeLinecap="round" strokeLinejoin="round" fill="none">
          {LIMBS.map((pts, i) => (
            <polyline key={i} points={pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} />
          ))}
        </g>
        <circle cx={X(50)} cy={Y(5)} r={22} fill="rgba(239,230,207,0.09)" />

        {/* Channels */}
        {v.edges.map((e, i) => {
          const a = v.nodes[e.a];
          const b = v.nodes[e.b];
          if (!a || !b) return null;
          const worn = !e.impassable && e.uses >= e.capacity;
          const stroke = e.impassable ? INK.vermilion : e.uses > 0 ? INK.gold : e.fragile ? STRAINED : 'rgba(150, 200, 180, 0.55)';
          const mx = (X(a.x) + X(b.x)) / 2;
          const my = (Y(a.y) + Y(b.y)) / 2;
          return (
            <g key={i} data-channel={`${e.a}-${e.b}`}>
              <title>{`${name(e.meridian)} meridian${e.impassable ? ' — fractured' : e.fragile ? ' — strained (cracks on a second pass)' : ''} · ${e.uses}/${e.capacity}`}</title>
              <line
                x1={X(a.x)}
                y1={Y(a.y)}
                x2={X(b.x)}
                y2={Y(b.y)}
                stroke={stroke}
                strokeOpacity={worn ? 0.35 : e.impassable ? 0.75 : 1}
                strokeWidth={e.uses > 0 ? 4 : 2}
                strokeDasharray={e.impassable ? '6 5' : e.fragile ? '2 5' : undefined}
                strokeLinecap="round"
              />
              {e.impassable && (
                <text x={mx} y={my + 4} textAnchor="middle" fontSize={12} fill={INK.vermilion}>
                  ✕
                </text>
              )}
              {e.uses > 1 && (
                <text x={mx} y={my - 6} textAnchor="middle" fontSize={10} fill={INK.gold}>
                  ×{e.uses}
                </text>
              )}
            </g>
          );
        })}

        {/* The circuit so far */}
        {v.route.length > 1 && (
          <polyline
            points={v.route.map((n) => `${X(v.nodes[n]?.x ?? 0)},${Y(v.nodes[n]?.y ?? 0)}`).join(' ')}
            fill="none"
            stroke={INK.gold}
            strokeOpacity={0.35}
            strokeWidth={10}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Acupoints */}
        {v.nodes.map((n, i) => {
          const dantian = i === 0;
          const isEnd = i === end && v.outcome === 'open';
          const reachable = legal.has(i);
          const cleared = n.blockage && visited.has(i);
          const r = dantian ? 15 : 9;
          return (
            <g
              key={i}
              className={reachable ? styles.reachable : undefined}
              onClick={() => go(i)}
              data-node={i}
              data-reachable={reachable ? '1' : undefined}
              role={reachable ? 'button' : undefined}
              aria-label={reachable ? `Route the circuit to point ${i}` : undefined}
            >
              {isEnd && <circle cx={X(n.x)} cy={Y(n.y)} r={r + 8} fill="none" stroke={INK.gold} strokeWidth={2} className={styles.pulse} />}
              {reachable && <circle cx={X(n.x)} cy={Y(n.y)} r={r + 5} fill="none" stroke={INK.jade} strokeWidth={2} />}
              <circle
                cx={X(n.x)}
                cy={Y(n.y)}
                r={r}
                fill={n.blockage ? (cleared ? '#5c4a1c' : '#5a1a14') : dantian ? '#3c2f12' : INK.lacquer}
                stroke={n.blockage ? (cleared ? INK.gold : INK.vermilion) : visited.has(i) ? INK.gold : 'rgba(239,230,207,0.55)'}
                strokeWidth={2}
              />
              {(dantian || n.blockage) && (
                <text x={X(n.x)} y={Y(n.y) + (dantian ? 5 : 4)} textAnchor="middle" fontSize={dantian ? 15 : 11} fill={INK.paper} pointerEvents="none">
                  {dantian ? '丹' : cleared ? '通' : '塞'}
                </text>
              )}
            </g>
          );
        })}

        {/* Legend */}
        <g fontSize={11} fill={INK.dim}>
          {(
            [
              ['open channel', 'rgba(150, 200, 180, 0.8)', undefined],
              ['strained: cracks on a 2nd pass', STRAINED, '2 5'],
              ['fractured: impassable', INK.vermilion, '6 5'],
              ['your circuit', INK.gold, undefined],
            ] as const
          ).map(([label, colour, dash], i) => (
            <g key={label} transform={`translate(12, ${300 + i * 20})`}>
              <line x1={0} y1={0} x2={22} y2={0} stroke={colour} strokeWidth={2.5} strokeDasharray={dash} />
              <text x={30} y={4}>
                {label}
              </text>
            </g>
          ))}
          <g transform="translate(12, 384)">
            <circle cx={11} cy={0} r={8} fill="#5a1a14" stroke={INK.vermilion} strokeWidth={2} />
            <text x={11} y={4} textAnchor="middle" fill={INK.paper} fontSize={10}>
              塞
            </text>
            <text x={30} y={4}>
              blockage: the circuit must pass
            </text>
          </g>
        </g>

        {/* Status */}
        <g fontSize={13} fill={INK.paper} textAnchor="end">
          <text x={628} y={40} fontSize={15} fontWeight={600}>
            {v.purpose === 'clear' ? 'Clearing' : 'Breakthrough'}
          </text>
          {v.purpose === 'clear' && (
            <text x={628} y={58} fill={INK.dim} fontSize={11}>
              {v.targets.map(name).join(', ')}
            </text>
          )}
          <text x={628} y={92}>
            Moves {v.moves} / {v.moveLimit}
          </text>
          <text x={628} y={110} fill={spare <= 2 ? INK.vermilion : INK.dim} fontSize={11}>
            {spare} to spare
          </text>
          <text x={628} y={138}>
            Blockages {passed} / {blockages}
          </text>
          {v.cracks.length > 0 && (
            <text x={628} y={160} fill={INK.vermilion} fontSize={11}>
              cracked: {v.cracks.map(name).join(', ')}
            </text>
          )}
        </g>
      </svg>
      <div className={styles.boardActions}>
        <button type="button" onClick={() => minigameDriver.getState().move({ kind: 'clear', cell: -1 })} disabled={v.route.length < 2 || v.outcome !== 'open'}>
          Take back ⌫
        </button>
        <button type="button" onClick={() => minigameDriver.getState().move({ kind: 'submit' })} disabled={v.outcome !== 'open'} data-testid="submit">
          Close the circuit ⏎
        </button>
      </div>
    </div>
  );
}
