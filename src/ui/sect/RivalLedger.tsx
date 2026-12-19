/**
 * @module ui/sect/RivalLedger
 * The rival ledger (docs/03 §5, docs/08 M5): the Contribution Hall board as
 * the disciple reads it (layer and APPARENT merit, forged credits included),
 * then the traces the disciple has found (evidence: who and what) or only
 * sensed (suspicion: a place and a feeling). Undiscovered traces, true merit
 * and rivals' plans never reach this panel (the Perception Firewall).
 */
import { usePerceivedRun } from '../bridge/selectors.ts';
import { gameContent } from '../store.ts';
import { usePanelStore } from './panelStore.ts';
import styles from './Sect.module.css';

const METHOD_LABEL: Readonly<Record<string, string>> = Object.fromEntries(Object.values(gameContent.sabotage).map((s) => [s.method, s.name]));

export function RivalLedger() {
  const view = usePerceivedRun();
  const close = usePanelStore((s) => s.close);
  if (!view) return null;
  const board = [...view.rivals].sort((a, b) => b.merit - a.merit);
  return (
    <section className={styles.card} data-testid="rival-ledger">
      <div className={styles.head}>
        <span className={styles.hanzi}>功</span>
        <span className={styles.name}>The Merit Board</span>
        <button type="button" className={styles.close} onClick={close} aria-label="Close">
          ✕
        </button>
      </div>
      <table className={styles.table}>
        <tbody>
          <tr>
            <td>
              <strong>You</strong>
            </td>
            <td>Layer {view.character.cultivation.layer}</td>
            <td className={styles.price}>{view.merit.net} merit</td>
          </tr>
          {board.map((r) => (
            <tr key={r.id} data-rival={r.id}>
              <td>
                {r.name}
                {r.expelled ? <span className={styles.flawed}> · expelled</span> : r.exposed ? <span className={styles.suspicious}> · exposed</span> : null}
                {r.pact !== 'none' && <span className={styles.small}> · {r.pact}</span>}
              </td>
              <td>Layer {r.layer}</td>
              <td className={styles.price}>{r.merit} merit</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={styles.head} style={{ marginTop: 12 }}>
        <span className={styles.name}>Traces</span>
      </div>
      {view.world.evidence.length === 0 ? (
        <div className={styles.small}>You have found nothing yet. Look closely at the places rivals would cheat.</div>
      ) : (
        <table className={styles.table} data-testid="traces">
          <tbody>
            {view.world.evidence.map((t) => (
              <tr key={t.id} data-status={t.status}>
                <td>
                  <strong className={t.status === 'evidence' ? styles.flawed : styles.suspicious}>
                    {t.status === 'evidence' ? 'Evidence' : t.status === 'suspicion' ? 'Suspicion' : 'Spent'}
                  </strong>{' '}
                  · {t.siteName}
                  {t.actor && t.method ? ` · ${gameContent.npcs.get(t.actor).name}, ${METHOD_LABEL[t.method] ?? t.method}` : ''}
                  <div className={styles.small}>{t.text}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
