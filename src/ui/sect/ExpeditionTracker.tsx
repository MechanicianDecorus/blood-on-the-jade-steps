/**
 * @module ui/sect/ExpeditionTracker
 * The expedition path tracker (docs/03 §8.1, docs/08 M5): the node kinds drawn
 * when the expedition was committed, the stop the disciple stands at, and the
 * choice to press on or turn back. Perceived state only (`pending.path`).
 */
import { usePerceivedRun } from '../bridge/selectors.ts';
import { gameContent, gameStore } from '../store.ts';
import styles from './Sect.module.css';

const NODE_LABEL: Readonly<Record<string, string>> = {
  herbs: 'Herbs',
  beast: 'Beast',
  ruins: 'Ruins',
  wanderer: 'Wanderer',
  ambush: 'Ambush',
  shrine: 'Shrine',
};

export function ExpeditionTracker() {
  const view = usePerceivedRun();
  const pending = view?.pending;
  if (!view || pending?.kind !== 'expedition' || view.inBattle) return null;
  const name = gameContent.expeditions.find(pending.expedition as `exp.${string}`)?.name ?? pending.expedition;
  const choose = (option: number) => () => void gameStore.getState().dispatch({ type: 'expedition_choice', option });
  return (
    <div className={styles.tracker} data-testid="expedition-tracker">
      <strong>{name}</strong>
      {pending.path.map((kind, i) => (
        <span key={i} className={i < pending.step ? styles.nodeDone : i === pending.step ? styles.nodeNow : styles.node} data-node={kind}>
          {NODE_LABEL[kind] ?? kind}
        </span>
      ))}
      <button type="button" className={styles.btn} onClick={choose(0)} data-testid="press-on">
        Press on
      </button>
      <button type="button" className={styles.btn} onClick={choose(1)}>
        Turn back
      </button>
    </div>
  );
}
