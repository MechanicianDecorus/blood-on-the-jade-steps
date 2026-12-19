/**
 * @module ui/narrative/DialogueBox
 * The conversation box (docs/06 §4.4, docs/08 M6), open while the run has a
 * dialogue: the speaker's portrait, name and title; a whisper banner when a
 * passive look caught something (the told verdict only); the line; and the
 * choices, numbered, each with an odds badge on a revealed check
 * ("[Alchemy 72%]", the figure hidden from the Tone-Deaf on social checks), and
 * a reason on those not yet open. The last check's result rides above the line.
 * Keys 1–9 choose, Esc walks away; a line with nothing left to say offers
 * "Take your leave" (1 or Enter). Reads the perceived dialogue only.
 */
import { useEffect, useState } from 'react';
import type { PerceivedChoice } from '../../core/scrutiny/perceiveNarrative.ts';
import type { GameCommand, SpriteId } from '../../core/schema/index.ts';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { gameStore } from '../store.ts';
import styles from './Dialogue.module.css';
import { Portrait } from './Portrait.tsx';

const WHISPER_LABEL = { flawed: 'Something is wrong', suspicious: 'Something is off', genuine: 'It seems sound' } as const;

/** "[Alchemy 72%]", or "[Social]" when the odds are hidden. */
export function oddsBadge(c: PerceivedChoice): string | null {
  if (!c.check) return null;
  return c.check.odds === null ? `[${c.check.stat}]` : `[${c.check.stat} ${Math.round(c.check.odds * 100)}%]`;
}

const send = (cmd: GameCommand) => void gameStore.getState().dispatch(cmd);

/** The check rolled on the way into the open node, if any (its `check` event precedes the node's). */
function useLastCheck(nodeKey: string | null): { label: string; passed: boolean } | null {
  const [last, setLast] = useState<{ label: string; passed: boolean; node: string } | null>(null);
  useEffect(() => {
    let seen = gameStore.getState().eventSeq;
    return gameStore.subscribe((s) => {
      if (s.eventSeq === seen) return;
      const fresh = s.events.filter((e) => e.seq > seen);
      seen = s.eventSeq;
      let check: { label: string; passed: boolean } | null = null;
      for (const { event } of fresh) {
        if (event.type === 'check') check = { label: event.label, passed: event.passed };
        else if (event.type === 'dialogue' && check) {
          setLast({ ...check, node: `${event.tree}:${event.node}` });
          check = null;
        }
      }
    });
  }, []);
  return last && last.node === nodeKey ? last : null;
}

export function DialogueBox() {
  const view = usePerceivedRun();
  const d = view?.dialogue ?? null;
  const last = useLastCheck(d ? `${d.tree}:${d.node}` : null);
  useEffect(() => {
    if (!d) return;
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        send({ type: 'end_dialogue' });
        return;
      }
      // A node with nothing left to say closes on 1 or Enter.
      if (d.choices.length === 0 && (e.key === '1' || e.key === 'Enter')) {
        send({ type: 'end_dialogue' });
        return;
      }
      const n = Number(e.key);
      const c = Number.isInteger(n) && n >= 1 ? d.choices[n - 1] : undefined;
      if (c?.enabled) send({ type: 'choose', choice: c.id });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [d]);
  if (!d) return null;
  const narrator = d.speaker === 'narrator';

  return (
    <section className={styles.box} data-testid="dialogue" data-tree={d.tree} data-node={d.node} role="dialog" aria-label={`Talking with ${d.speakerName}`}>
      {!narrator && d.sprite && (
        <div className={styles.portrait}>
          <Portrait sprite={d.sprite as SpriteId} />
        </div>
      )}
      <div className={styles.content}>
        <header className={styles.head}>
          <strong data-testid="dialogue-speaker">{narrator ? '' : d.speakerName}</strong>
          {!narrator && d.speakerTitle && <span className={styles.title}>{d.speakerTitle}</span>}
          <button type="button" className={styles.leave} onClick={() => send({ type: 'end_dialogue' })} data-testid="dialogue-leave" title="Walk away (Esc)">
            Walk away
          </button>
        </header>
        {d.whisper && (
          <div className={`${styles.whisper} ${styles[d.whisper.perceived]}`} data-testid="dialogue-whisper" data-perceived={d.whisper.perceived}>
            <span className={styles.eye} aria-hidden>
              ◉
            </span>
            <strong>{WHISPER_LABEL[d.whisper.perceived]}.</strong> {d.whisper.text}
          </div>
        )}
        {last && (
          <div className={last.passed ? styles.passed : styles.failed} data-testid="dialogue-check" data-passed={last.passed}>
            {last.label}: {last.passed ? 'success' : 'failure'}
          </div>
        )}
        <p className={narrator ? styles.narration : styles.line} data-testid="dialogue-text">
          {d.text}
        </p>
        <ol className={styles.choices}>
          {d.choices.map((c, i) => {
            const badge = oddsBadge(c);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  className={styles.choice}
                  disabled={!c.enabled}
                  onClick={() => send({ type: 'choose', choice: c.id })}
                  data-testid="dialogue-choice"
                  data-choice={c.id}
                >
                  <span className={styles.num}>{i + 1}.</span>
                  {badge && (
                    <span className={styles.badge} data-testid="odds-badge">
                      {badge}
                    </span>
                  )}
                  <span>{c.text}</span>
                  {c.closes && <span className={styles.closes}> (leave)</span>}
                  {c.reason && (
                    <span className={styles.reason} data-testid="choice-reason">
                      {c.reason}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {d.choices.length === 0 && (
            <li>
              <button type="button" className={styles.choice} onClick={() => send({ type: 'end_dialogue' })} data-testid="dialogue-end">
                <span className={styles.num}>1.</span>
                <span>{narrator ? 'Go.' : 'Take your leave.'}</span>
                <span className={styles.closes}> (leave)</span>
              </button>
            </li>
          )}
        </ol>
      </div>
    </section>
  );
}
