/**
 * @module ui/meta/Constellation
 * The echo constellation of the Wheel screen (docs/06 §8.6, docs/08 M7): the
 * twelve Dao Echoes as two rings of stars, unlocks outside and memories within,
 * around the wheel's hub. An earned star is lit and named, and the earned stars
 * of a ring are joined; an unearned one is a silhouette whose trigger is the
 * hint. Choosing a star shows it in the plate beneath. Presentation only: it
 * reads the profile's echo list and the echo catalogue.
 */
import { useState } from 'react';
import type { DaoEchoDef, EchoId } from '../../core/schema/index.ts';
import { gameContent } from '../store.ts';
import styles from './Wheel.module.css';

const SIZE = 420;
const C = SIZE / 2;
const RING = { unlock: 168, memory: 96 } as const;
/** A four-pointed star, unit radius. */
const STAR = 'M0,-1 L0.22,-0.22 L1,0 L0.22,0.22 L0,1 L-0.22,0.22 L-1,0 L-0.22,-0.22 Z';

interface Placed {
  readonly def: DaoEchoDef;
  readonly x: number;
  readonly y: number;
  readonly earned: boolean;
  readonly fresh: boolean;
}

function place(defs: readonly DaoEchoDef[], r: number, turn: number, earned: ReadonlySet<EchoId>, fresh: ReadonlySet<EchoId>): Placed[] {
  return defs.map((def, i) => {
    const a = ((i / defs.length + turn) * 2 - 0.5) * Math.PI;
    return { def, x: C + r * Math.cos(a), y: C + r * Math.sin(a), earned: earned.has(def.id), fresh: fresh.has(def.id) };
  });
}

/** Joins a ring's earned stars in ring order (a closed figure when three or more are lit). */
function figure(stars: readonly Placed[]): string {
  const lit = stars.filter((s) => s.earned);
  if (lit.length < 2) return '';
  const path = lit.map((s, i) => `${i === 0 ? 'M' : 'L'}${s.x.toFixed(1)},${s.y.toFixed(1)}`).join(' ');
  return lit.length > 2 ? `${path} Z` : path;
}

function grantText(e: DaoEchoDef): string {
  const parts = e.grants.map((g) => {
    switch (g.kind) {
      case 'origin':
        return `Origin: ${gameContent.origins.find(g.origin)?.name ?? g.origin}`;
      case 'root':
        return `Spirit Root: ${gameContent.roots.find(g.root)?.name ?? g.root}`;
      case 'trait':
        return `Trait: ${gameContent.traits.find(g.trait)?.name ?? g.trait}`;
      case 'heirloom':
        return `Heirloom: ${gameContent.items.find(g.item)?.name ?? g.item}`;
      case 'knowledge':
        return `Knowledge: ${gameContent.knowledge.find(g.knowledge)?.name ?? g.knowledge}`;
      case 'clues':
        return `Every clue to the ${gameContent.qiyu.find(g.qiyu)?.name ?? 'Qiyu'}, known from Day 1`;
    }
  });
  if (e.burden > 0) parts.push(`Burden ${e.burden} when carried`);
  return parts.join(' · ');
}

export function Constellation({ echoes, fresh }: { echoes: readonly EchoId[]; fresh: readonly EchoId[] }) {
  const earned = new Set(echoes);
  const freshSet = new Set(fresh);
  const all = gameContent.echoes.all;
  const unlocks = place(
    all.filter((e) => e.kind === 'unlock'),
    RING.unlock,
    0,
    earned,
    freshSet,
  );
  const memories = place(
    all.filter((e) => e.kind === 'memory'),
    RING.memory,
    0.1,
    earned,
    freshSet,
  );
  const stars = [...unlocks, ...memories];
  const [chosen, choose] = useState<EchoId | null>(fresh[0] ?? null);
  const pick = stars.find((s) => s.def.id === chosen) ?? null;

  return (
    <div className={styles.constellation} data-testid="constellation" data-earned={echoes.length}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} role="img" aria-label={`${echoes.length} of ${all.length} echoes earned`}>
        <circle cx={C} cy={C} r={RING.unlock} className={styles.orbit} />
        <circle cx={C} cy={C} r={RING.memory} className={styles.orbit} />
        <circle cx={C} cy={C} r={34} className={styles.hub} />
        <text x={C} y={C + 10} className={styles.hubGlyph} textAnchor="middle">
          轮
        </text>
        <path d={figure(unlocks)} className={styles.figure} />
        <path d={figure(memories)} className={styles.figure} />
        {stars.map((s) => {
          const r = s.earned ? 11 : 7;
          const below = s.y > C + 4;
          return (
            <g
              key={s.def.id}
              className={`${styles.star} ${s.earned ? styles.lit : styles.unlit} ${s.fresh ? styles.fresh : ''} ${chosen === s.def.id ? styles.chosen : ''}`}
              transform={`translate(${s.x.toFixed(1)},${s.y.toFixed(1)})`}
              tabIndex={0}
              role="button"
              aria-label={s.earned ? s.def.name : `Unearned echo: ${s.def.trigger}`}
              aria-pressed={chosen === s.def.id}
              onClick={() => choose(s.def.id)}
              onKeyDown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && choose(s.def.id)}
              onMouseEnter={() => choose(s.def.id)}
              data-testid={`echo-star-${s.def.id}`}
              data-earned={s.earned ? '1' : '0'}
            >
              <circle r={18} className={styles.hit} />
              {s.fresh && <circle r={17} className={styles.halo} />}
              <path d={STAR} transform={`scale(${r})`} />
              <text y={below ? 26 : -18} textAnchor="middle" className={styles.starName}>
                {s.earned ? s.def.name : '?'}
              </text>
            </g>
          );
        })}
      </svg>
      <div className={styles.legend} aria-hidden>
        <span>
          <b>解</b> outer ring · unlocks, offered to every later life
        </span>
        <span>
          <b>忆</b> inner ring · memories, carried at a price
        </span>
      </div>
      <div className={styles.plate} data-testid="echo-plate">
        {pick ? (
          <>
            <strong>
              {pick.earned ? pick.def.name : 'An unlit star'}
              <span className={styles.kind}>{pick.def.kind === 'unlock' ? '解 unlock' : '忆 memory'}</span>
              {pick.fresh && <span className={styles.new}>new</span>}
            </strong>
            <span className={styles.hint}>{pick.earned ? pick.def.trigger : `Hint: ${pick.def.trigger}`}</span>
            {pick.earned && <span>{grantText(pick.def)}</span>}
          </>
        ) : (
          <span className={styles.hint}>
            {echoes.length} of {all.length} stars lit. Point at one to read it; an unlit star tells how it is earned.
          </span>
        )}
      </div>
    </div>
  );
}
