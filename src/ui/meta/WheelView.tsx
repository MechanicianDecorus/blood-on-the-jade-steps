/**
 * @module ui/meta/WheelView
 * The Wheel 轮回 (docs/06 §8.6, docs/08 M7): the meta menu between lives. The
 * life just concluded (its epitaph and the echoes it woke), the scroll of past
 * lives, karma, the echo constellation (ui/meta/Constellation), and the way on
 * into creation with the new options lit. Reachable from the title card and
 * from every end-of-life screen. Reads the profile (`meta`) and the store's
 * `lastLife`; it never reads or changes a run.
 */
import type { RunEndKind, RunSummary } from '../../core/schema/index.ts';
import { describeSlot } from '../../core/calendar/time.ts';
import { useCreationStore } from '../creation/creationStore.ts';
import { gameContent, gameStore, useAppStore, useGameStore } from '../store.ts';
import { Constellation } from './Constellation.tsx';
import styles from './Wheel.module.css';

const END_LABEL: Readonly<Record<RunEndKind, string>> = {
  promoted: 'Promoted',
  expelled: 'Expelled',
  killed: 'Killed',
  crippled: 'Crippled',
  missed_cutoff: 'Passed over',
  abandoned: 'Walked away',
};

function LifeLine({ s, n }: { s: RunSummary; n: number }) {
  const origin = gameContent.origins.find(s.origin)?.name ?? s.origin;
  const root = gameContent.roots.find(s.root)?.name ?? s.root;
  return (
    <li data-testid="life" data-end={s.end}>
      <div className={styles.lifeHead}>
        <span className={styles.lifeNo}>Life {n}</span>
        <span className={styles.end} data-end={s.end}>
          {END_LABEL[s.end]}
          {s.assessmentRank !== null && ` · rank ${s.assessmentRank}`}
        </span>
      </div>
      <p className={styles.epitaph} data-testid="epitaph">
        {s.epitaph}
      </p>
      <div className={styles.lifeFoot}>
        {origin} · {root} · {describeSlot(s.endedAtSlot)}
      </div>
    </li>
  );
}

function begin(): void {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  useCreationStore.getState().begin(useAppStore.getState().seed, gameStore.getState().meta);
  useAppStore.getState().setScene('creation');
}

export function WheelView() {
  const meta = useGameStore((s) => s.meta);
  const last = useGameStore((s) => s.lastLife);
  const live = useGameStore((s) => s.run !== null && s.run.ended === null);
  const setScene = useAppStore((s) => s.setScene);
  const { virtuous, ruthless } = meta.karma;
  const total = Math.max(1, virtuous + ruthless);
  // The life just concluded has its own card; the scroll holds the ones before it.
  const lastAt = last ? meta.history.findIndex((s) => s.runId === last.summary.runId) : -1;
  const lastNo = lastAt >= 0 ? meta.totalRuns - lastAt : meta.totalRuns;
  const earlier = meta.history.map((s, i) => ({ s, n: meta.totalRuns - i })).filter(({ s }) => s.runId !== last?.summary.runId);

  return (
    <div className={styles.root} data-testid="wheel" data-lives={meta.totalRuns}>
      <header className={styles.head}>
        <span className={styles.glyph}>轮回</span>
        <div>
          <h1>The Wheel</h1>
          <p>
            {meta.totalRuns === 0
              ? 'No life has turned it yet. What one life learns, the next may remember.'
              : `${meta.totalRuns} ${meta.totalRuns === 1 ? 'life has' : 'lives have'} turned it. Echoes grant choices and memories, never strength.`}
          </p>
        </div>
      </header>

      <div className={styles.body}>
        <section className={styles.lives} aria-label="Past lives">
          {last && (
            <div className={styles.lastLife} data-testid="last-life">
              <h2>
                This life · Life {lastNo}
                <span className={styles.lastEnd}>{END_LABEL[last.summary.end]}</span>
              </h2>
              <p className={styles.epitaph}>{last.summary.epitaph}</p>
              {last.earned.length > 0 ? (
                <ul className={styles.woke}>
                  {last.earned.map((id) => (
                    <li key={id} data-testid={`woke-${id}`} data-fresh={last.fresh.includes(id) ? '1' : '0'}>
                      {gameContent.echoes.find(id)?.name ?? id}
                      {last.fresh.includes(id) && <span className={styles.new}>new</span>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={styles.quiet}>No echo woke. The wheel turns all the same.</p>
              )}
            </div>
          )}
          <h2>{last ? 'Earlier lives' : 'Past lives'}</h2>
          {earlier.length === 0 ? (
            <p className={styles.quiet}>{last ? 'None before this one.' : 'The scroll is blank.'}</p>
          ) : (
            <ol className={styles.scroll}>
              {earlier.map(({ s, n }) => (
                <LifeLine key={s.runId} s={s} n={n} />
              ))}
            </ol>
          )}
          <h2 className={styles.karmaHead}>Karma</h2>
          <div className={styles.karma} data-testid="karma" data-virtuous={virtuous} data-ruthless={ruthless}>
            <span className={styles.karmaLabel}>善 Virtuous {virtuous}</span>
            <div className={styles.karmaBar} aria-hidden>
              <span className={styles.virtue} style={{ width: `${(virtuous / total) * 100}%` }} />
              <span className={styles.ruth} style={{ width: `${(ruthless / total) * 100}%` }} />
            </div>
            <span className={styles.karmaLabel}>Ruthless {ruthless} 恶</span>
          </div>
        </section>

        <section className={styles.stars} aria-label="Echoes">
          <Constellation echoes={meta.echoes} fresh={last?.fresh ?? []} />
        </section>
      </div>

      <footer className={styles.foot}>
        <button type="button" className={styles.ghost} onClick={() => setScene('title')} data-testid="wheel-title">
          Return to the title
        </button>
        {live ? (
          <span className={styles.quiet}>A life is still under way; finish it before beginning another.</span>
        ) : (
          <button type="button" className={styles.primary} onClick={begin} data-testid="wheel-begin" autoFocus>
            Begin another life
          </button>
        )}
      </footer>
    </div>
  );
}
