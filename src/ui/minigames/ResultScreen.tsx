/**
 * @module ui/minigames/ResultScreen
 * What a session came to (docs/04 §3.2): the grade in a seal, the score, the
 * sim's own summary lines and every consequence the resolving dispatch
 * produced (gains in gold, cures in jade, setbacks in vermilion).
 */
import type { DomainEvent, Grade } from '../../core/schema/index.ts';
import type { MinigameOutcome } from '../bridge/minigame.ts';
import { gameContent } from '../store.ts';
import { GRADE_INK } from './ink.ts';
import styles from './Minigame.module.css';

const GRADE_WORD: Readonly<Record<Grade, string>> = {
  S: 'Flawless 圆满',
  A: 'Refined 精',
  B: 'Sound 稳',
  C: 'Passable 平',
  F: 'Failed 败',
};

type Line = { readonly tone: 'gain' | 'cure' | 'harm' | 'plain'; readonly text: string };

const itemName = (id: string) => gameContent.items.find(id as never)?.name ?? id;
const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const setbackName = (id: string) => gameContent.setbacks.find(id as never)?.name ?? id.replace('_', ' ');

/** The consequences worth a line, in the order they happened. */
export function consequenceLines(events: readonly DomainEvent[]): Line[] {
  const out: Line[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'cultivation':
        out.push({ tone: 'gain', text: `Cultivation +${e.gain} (Layer ${e.layer}, ${e.progress} toward the next)` });
        break;
      case 'bottleneck':
        out.push({ tone: 'plain', text: `A bottleneck at Layer ${e.layer}: break through to go on` });
        break;
      case 'breakthrough':
        out.push({ tone: 'gain', text: `Breakthrough! Qi Condensation, Layer ${e.layer}` });
        break;
      case 'item_gained':
        out.push({ tone: 'gain', text: `+${e.qty} ${itemName(e.item)}` });
        break;
      case 'item_lost':
        out.push({ tone: 'plain', text: `−${e.qty} ${itemName(e.item)}` });
        break;
      case 'currency':
        if (e.spiritStones !== 0) out.push({ tone: e.spiritStones > 0 ? 'gain' : 'harm', text: `${e.spiritStones > 0 ? '+' : ''}${e.spiritStones} spirit stones` });
        if (e.merit !== 0) out.push({ tone: e.merit > 0 ? 'gain' : 'harm', text: `${e.merit > 0 ? '+' : ''}${e.merit} merit` });
        break;
      case 'setback':
        out.push({ tone: 'harm', text: `${setbackName(e.setback)} +${e.amount} — ${e.cause}` });
        break;
      case 'cured':
        out.push({
          tone: 'cure',
          text: e.meridian ? `${capitalised(e.meridian)} meridian eased (${e.amount} step${e.amount === 1 ? '' : 's'})` : `${setbackName(e.setback)} eased by ${e.amount}`,
        });
        break;
      case 'tempering':
        out.push({ tone: 'gain', text: `Body tempering +${e.gain} (stage ${e.stage}, ${e.progress} toward the next)` });
        break;
      case 'check':
        out.push({ tone: e.passed ? 'cure' : 'harm', text: `${e.label}: ${e.passed ? 'passed' : 'failed'}` });
        break;
      case 'run_ended':
        out.push({ tone: 'harm', text: `The run ends (${e.kind.replace('_', ' ')}): ${e.cause}` });
        break;
      default:
        break;
    }
  }
  return out;
}

export function ResultScreen({ outcome, onContinue }: { outcome: MinigameOutcome; onContinue: () => void }) {
  const lines = consequenceLines(outcome.events);
  return (
    <div className={styles.result} data-testid="minigame-result" data-grade={outcome.grade}>
      <div className={styles.seal} style={{ color: GRADE_INK[outcome.grade], borderColor: GRADE_INK[outcome.grade] }} data-testid="minigame-grade">
        {outcome.grade}
      </div>
      <div className={styles.resultText}>
        <h3>{GRADE_WORD[outcome.grade]}</h3>
        <p className={styles.resultScore}>
          {outcome.auto ? 'The Practiced Routine' : `Score ${Math.round(outcome.score * 100)}%`}
          {outcome.catastrophic && <strong className={styles.harm}> · catastrophe</strong>}
        </p>
        {outcome.summary.length > 0 && (
          <ul className={styles.summary}>
            {outcome.summary.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        )}
        {lines.length > 0 && (
          <ul className={styles.effects} data-testid="minigame-effects">
            {lines.map((l, i) => (
              <li key={i} className={styles[l.tone]}>
                {l.text}
              </li>
            ))}
          </ul>
        )}
        <button type="button" className={styles.primary} onClick={onContinue} data-testid="minigame-continue" autoFocus>
          Continue
        </button>
      </div>
    </div>
  );
}
