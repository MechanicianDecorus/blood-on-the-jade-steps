/**
 * @module ui/creation/PreviewPanel
 * The creation screens' live preview (docs/06 §2): the derived stats and the
 * starting standings, rank, stones, items and knowledge the current draft
 * would make (ui/creation/preview.ts, read through the Perception Firewall).
 */
import { DERIVED_STATS, type DerivedStat } from '../../core/schema/index.ts';
import type { CreationPreview } from './preview.ts';
import styles from './PreviewPanel.module.css';

const STAT_LABEL: Readonly<Record<DerivedStat, string>> = {
  max_hp: 'Max HP',
  max_qi: 'Max Qi',
  max_posture: 'Posture',
  speed: 'Speed',
  attack: 'Attack',
  defense: 'Defense',
  qi_attack: 'Qi Attack',
  qi_defense: 'Qi Defense',
};

export function PreviewPanel({ preview }: { preview: CreationPreview }) {
  const { stats, factions } = preview;
  return (
    <aside className={styles.preview} data-testid="creation-preview">
      <h3 className={styles.sub}>The disciple</h3>
      {stats ? (
        <dl className={styles.stats}>
          {DERIVED_STATS.map((k) => (
            <div key={k} data-testid={`stat-${k}`}>
              <dt>{STAT_LABEL[k]}</dt>
              <dd>{stats[k]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className={styles.muted}>The draft cannot make a disciple yet.</p>
      )}
      <h3 className={styles.sub}>Standing</h3>
      <ul className={styles.standings}>
        {factions.map((f) => (
          <li key={f.id} data-testid={`standing-${f.id}`}>
            <span className={styles.fhanzi}>{f.hanzi}</span>
            <span>
              {f.name}
              <small>{f.rank ?? ''}</small>
            </span>
            <span className={f.standing < 0 ? styles.neg : f.standing > 0 ? styles.pos : styles.zero}>{f.standing > 0 ? `+${f.standing}` : f.standing}</span>
          </li>
        ))}
      </ul>
      <p className={styles.small}>
        {preview.spiritStones} spirit stones{preview.items.length > 0 ? ` · ${preview.items.join(', ')}` : ''}
      </p>
      {preview.knowledge.length > 0 && <p className={styles.small}>Knows: {preview.knowledge.join(', ')}</p>}
    </aside>
  );
}

