/**
 * @module ui/sect/ActivityPicker
 * The picker a slot-costing spot opens (docs/03 §3.2, §8, docs/08 M5): which
 * chore at a chore post, which rival to spar at the ring, which road at the
 * Foothill Trail. Any site where a rival's sabotage could leave its mark also
 * offers a night's stakeout (+20 to catch them). Every choice costs the slot
 * (⧗) and goes through `dispatch`.
 */
import type { ActivityParams, GameCommand, InteractableId } from '../../core/schema/index.ts';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { gameContent, gameStore } from '../store.ts';
import { usePanelStore } from './panelStore.ts';
import styles from './Sect.module.css';

interface Choice {
  readonly key: string;
  readonly label: string;
  readonly note?: string;
  readonly params: ActivityParams;
}

const SITES = new Set(Object.values(gameContent.sabotage).map((s) => s.site));

export function ActivityPicker({ target }: { target: InteractableId }) {
  const view = usePerceivedRun();
  const close = usePanelStore((s) => s.close);
  if (!view) return null;
  const zone = gameContent.zones.find(view.world.location.zone);
  const obj = zone?.interactables.find((o) => o.id === target);
  if (!zone || !obj) return null;
  const layer = view.character.cultivation.layer;
  const choices: Choice[] = [];
  switch (obj.activity) {
    case 'sect_chore':
      for (const c of gameContent.chores.all.filter((ch) => ch.zone === zone.id))
        choices.push({ key: c.id, label: c.name, note: `${c.merit[0]}–${c.merit[1]} merit`, params: { activity: 'sect_chore', chore: c.id } });
      break;
    case 'formal_spar':
      for (const r of view.rivals.filter((x) => !x.expelled))
        choices.push({ key: r.id, label: `Spar with ${r.name}`, note: `Layer ${r.layer}`, params: { activity: 'formal_spar', opponent: r.id } });
      break;
    case 'expedition':
      for (const x of gameContent.expeditions.all)
        choices.push({
          key: x.id,
          label: x.name,
          note: `danger ${x.danger} · ${x.nodes[0]}–${x.nodes[1]} stops${layer < x.minLayer ? ` · needs Layer ${x.minLayer}` : ''}`,
          params: { activity: 'expedition', expedition: x.id },
        });
      break;
    case 'rest':
      choices.push({ key: 'rest', label: 'Rest', params: { activity: 'rest' } });
      break;
    default:
      break;
  }
  if (SITES.has(obj.id)) choices.push({ key: 'stakeout', label: 'Keep watch here', note: 'catch a saboteur in the act', params: { activity: 'stakeout', target: obj.id } });
  const commit = (params: ActivityParams) => () => {
    close();
    gameStore.getState().dispatch({ type: 'commit_activity', params } satisfies GameCommand);
  };

  return (
    <section className={styles.card} data-testid="activity-picker" data-target={target}>
      <div className={styles.head}>
        <span className={styles.name}>{obj.name}</span>
        <button type="button" className={styles.close} onClick={close} aria-label="Close">
          ✕
        </button>
      </div>
      {obj.examineText && <div className={styles.sub}>{obj.examineText}</div>}
      {choices.length === 0 ? (
        <div className={styles.small}>Use the Activities drawer for this.</div>
      ) : (
        <table className={styles.table}>
          <tbody>
            {choices.map((c) => (
              <tr key={c.key}>
                <td>
                  {c.label}
                  {c.note && <div className={styles.small}>{c.note}</div>}
                </td>
                <td>
                  <button type="button" className={styles.btn} onClick={commit(c.params)} disabled={view.pending !== null || view.ended !== null} data-testid={`pick-${c.key}`}>
                    Begin<span className={styles.seal}>⧗</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
