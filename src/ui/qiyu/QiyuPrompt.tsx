/**
 * @module ui/qiyu/QiyuPrompt
 * The kneel prompt (docs/04 §8.3, docs/08 M7): once the Moon-Drinking Pool is
 * found (`qiyu_triggered`) and the disciple stands within reach of it, a seal
 * over the dock offers the one-night trial; `commit_qiyu` spends the slot and
 * opens it. Declining is walking away: the Glimpse is already earned. Reads the
 * perceived run's open spots only.
 */
import { EXAMINE_REACH, chebyshev } from '../../core/world/zones.ts';
import type { QiyuId } from '../../core/schema/index.ts';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { gameStore } from '../store.ts';
import styles from './Qiyu.module.css';

export function QiyuPrompt() {
  const view = usePerceivedRun();
  if (!view || view.ended || view.pending || view.dialogue) return null;
  const here = view.world.location.tile;
  const spot = view.world.spots.find((s) => s.status === 'triggered' && s.spot.some((t) => chebyshev(here, t) <= EXAMINE_REACH));
  if (!spot) return null;
  const kneel = (qiyu: QiyuId) => () => void gameStore.getState().dispatch({ type: 'commit_qiyu', qiyu });
  return (
    <div className={styles.prompt} role="dialog" aria-label={spot.name} data-testid="qiyu-prompt">
      <span className={styles.promptGlyph}>镜月</span>
      <div>
        <strong>{spot.name}</strong>
        <p>The moon lies drowned in the water, a hand’s width from where it should be. Something beneath it is waiting for a blade.</p>
      </div>
      <button type="button" className={styles.kneel} onClick={kneel(spot.qiyu)} data-testid="qiyu-kneel" title="Spends the Night. One chance in this life.">
        Kneel at the pool ⧗
      </button>
    </div>
  );
}
