/**
 * @module ui/minigames/ScriptureStudyView
 * Dao Comprehension 悟道 (docs/04 §5.2): the manual's glyph lattice in ink on
 * parchment. Verse marks (生 sheng, 克 ke, 对 dui) sit between the cells they
 * bind; wrong guesses leave smudges; each row ends in a seal button that marks
 * the row as doctored. Perceived tells only: a suspicious reader sees a
 * fresh-ink shimmer over the tampered row and one decoy, a reader who knows
 * the flaw sees the row outlined in vermilion.
 */
import { useEffect, useState } from 'react';
import type { PerceivedScriptureStudy } from '../../core/scrutiny/perceiveMinigame.ts';
import { minigameDriver } from '../store.ts';
import styles from './Board.module.css';

const PITCH = 66;
const CELL = 52;

function firstOpen(v: PerceivedScriptureStudy): number {
  const i = v.cells.findIndex((c) => c === null);
  return i < 0 ? 0 : i;
}

export function ScriptureStudyView({ view: v, frozen }: { view: PerceivedScriptureStudy; frozen: boolean }) {
  const [selected, setSelected] = useState(() => firstOpen(v));
  const n = v.size;
  const open = v.outcome === 'open';
  const move = minigameDriver.getState().move;
  const place = (glyph: number) => {
    if (open && v.cells[selected] === null) move({ kind: 'place', cell: selected, glyph });
  };

  // After a placement, walk on to the next empty cell.
  useEffect(() => {
    if (v.cells[selected] !== null) {
      const next = v.cells.findIndex((c, i) => c === null && i > selected);
      setSelected(next >= 0 ? next : firstOpen(v));
    }
  }, [v, selected]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const s = minigameDriver.getState();
      if (!open || !s.session) return;
      const row = Math.floor(selected / n);
      const col = selected % n;
      const go = (r: number, c: number) => setSelected(((r + n) % n) * n + ((c + n) % n));
      const digit = /^Digit([1-9])$/.exec(e.code);
      if (digit) {
        const g = v.glyphs[Number(digit[1]) - 1];
        if (g) place(g.id);
      } else if (e.code === 'ArrowLeft') go(row, col - 1);
      else if (e.code === 'ArrowRight') go(row, col + 1);
      else if (e.code === 'ArrowUp') go(row - 1, col);
      else if (e.code === 'ArrowDown') go(row + 1, col);
      else if (e.code === 'Backspace' || e.code === 'Delete') {
        if (v.origin[selected] === 'reader') move({ kind: 'clear', cell: selected });
      } else if (e.code === 'KeyH') move({ kind: 'hint' });
      else if (e.code === 'Enter') move({ kind: 'submit' });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const hanziOf = (id: number | null | undefined) => (id === null || id === undefined ? '' : (v.glyphs.find((g) => g.id === id)?.hanzi ?? '?'));
  const smudgeAt = new Map(v.smudges.map((s) => [s.cell, s.glyph]));
  const full = v.cells.every((c) => c !== null);
  const width = n * PITCH + 56;

  return (
    <div className={styles.board}>
      <div className={`${styles.parchment} ${frozen ? styles.frozen : ''}`} data-testid="minigame-board">
        <div className={styles.lattice} style={{ width, height: n * PITCH }}>
          {Array.from({ length: n }, (_, r) => {
            const shimmer = v.shimmerRows.includes(r);
            const vermilion = v.vermilionRow === r;
            const sealed = v.marked === r;
            return (
              <div
                key={`row-${r}`}
                className={`${styles.row} ${shimmer ? styles.shimmer : ''} ${vermilion ? styles.vermilion : ''}`}
                style={{ top: r * PITCH + (PITCH - CELL) / 2 - 4, width: n * PITCH - (PITCH - CELL) + 8 }}
                data-row={r}
                data-shimmer={shimmer ? '1' : undefined}
                data-vermilion={vermilion ? '1' : undefined}
              >
                {sealed && <span className={styles.rowSeal}>印</span>}
              </div>
            );
          })}
          {v.cells.map((c, i) => {
            const r = Math.floor(i / n);
            const col = i % n;
            const origin = v.origin[i];
            const smudge = smudgeAt.get(i);
            return (
              <button
                type="button"
                key={i}
                className={`${styles.cell} ${origin ? styles[origin] : ''} ${i === selected && open ? styles.selected : ''}`}
                style={{ left: col * PITCH + (PITCH - CELL) / 2, top: r * PITCH + (PITCH - CELL) / 2, width: CELL, height: CELL }}
                onClick={() => setSelected(i)}
                data-cell={i}
                aria-label={`Row ${r + 1}, column ${col + 1}${c === null ? ', empty' : `, ${hanziOf(c)}`}`}
              >
                {c !== null ? hanziOf(c) : smudge !== undefined ? <span className={styles.smudge}>{hanziOf(smudge)}</span> : ''}
              </button>
            );
          })}
          {v.marks.map((m, k) => {
            const horizontal = m.b === m.a + 1;
            const ra = Math.floor(m.a / n);
            const ca = m.a % n;
            const x = (ca + (horizontal ? 1 : 0.5)) * PITCH;
            const y = (ra + (horizontal ? 0.5 : 1)) * PITCH;
            return (
              <span key={k} className={`${styles.verse} ${styles[m.rel]}`} style={{ left: x - 10, top: y - 10 }} title={m.rel}>
                {m.hanzi}
              </span>
            );
          })}
          {Array.from({ length: n }, (_, r) => (
            <button
              type="button"
              key={`seal-${r}`}
              className={`${styles.sealButton} ${v.wrongMarks.includes(r) ? styles.wrongSeal : ''}`}
              style={{ left: n * PITCH + 8, top: r * PITCH + (PITCH - 34) / 2 }}
              onClick={() => open && move({ kind: 'mark_tamper', row: r })}
              disabled={!open || v.marked !== null || v.wrongMarks.includes(r)}
              title="Mark this verse row as doctored (a wrong mark costs two mistakes)"
              data-seal={r}
            >
              印
            </button>
          ))}
        </div>
      </div>
      <div className={styles.palette}>
        {v.glyphs.map((g, k) => (
          <button type="button" key={g.id} onClick={() => place(g.id)} disabled={!open || v.cells[selected] !== null} data-glyph={g.id}>
            <span className={styles.glyph}>{g.hanzi}</span>
            <kbd>{k + 1}</kbd>
          </button>
        ))}
      </div>
      <div className={styles.boardActions}>
        <span className={styles.blots} title={`One more than ${v.mistakesAllowed} mistakes ends the study`}>
          {Array.from({ length: v.mistakesAllowed }, (_, k) => (
            <span key={k} className={k < v.mistakes ? styles.blot : styles.blotEmpty} />
          ))}
          <em>
            {v.mistakes} of {v.mistakesAllowed} mistakes
          </em>
        </span>
        <button type="button" onClick={() => move({ kind: 'clear', cell: selected })} disabled={!open || v.origin[selected] !== 'reader'}>
          Clear
        </button>
        <button type="button" onClick={() => move({ kind: 'hint' })} disabled={!open || v.hintsLeft <= 0}>
          Hint ({v.hintsLeft})
        </button>
        <button type="button" onClick={() => move({ kind: 'submit' })} disabled={!open || !full} data-testid="submit">
          Seal the reading ⏎
        </button>
      </div>
    </div>
  );
}
