/**
 * @module ui/combat/BattleHud
 * The battle HUD (docs/05 §2, docs/08 M3): the encounter plaque and the
 * initiative timeline along the top, the command panel along the bottom, and
 * the result called over the stage when the fight ends. Reads the perceived
 * battle only; writes only `{ type: 'battle', command }` through dispatch.
 */
import { useCallback, useEffect, useState } from 'react';
import type { BattleCommand, CombatantId, DomainEvent } from '../../core/schema/index.ts';
import { MANIFEST } from '../../engine/assets/manifest.ts';
import { gameStore, useAppStore } from '../store.ts';
import styles from './BattleHud.module.css';
import { CommandPanel } from './CommandPanel.tsx';
import { Timeline } from './Timeline.tsx';
import type { BattleStageView } from './useBattleStage.ts';

const CONTEXT_LABEL: Readonly<Record<string, string>> = {
  spar: 'Formal spar',
  ambush: 'Ambush',
  beast: 'Beast',
  duel: 'Duel',
  assessment: 'Assessment',
  inheritance: 'Inheritance trial',
};

/** "Zhao Tiehan", "Bandit Cultivator ×2 · Needle Assassin". */
function foesLabel(names: readonly string[]): string {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([n, k]) => (k > 1 ? `${n} ×${k}` : n)).join(' · ');
}

const RESULT: Readonly<Record<'victory' | 'defeat' | 'fled', { glyph: string; text: string }>> = {
  victory: { glyph: '胜', text: 'Victory' },
  defeat: { glyph: '败', text: 'Defeat' },
  fled: { glyph: '遁', text: 'Escaped' },
};

const TOAST_MS = 2600;

export function BattleHud({ stage }: { stage: BattleStageView }) {
  const { battle, outcome } = stage;
  const [preview, setPreview] = useState<string | null>(null);
  const [target, setTarget] = useState<CombatantId | null>(null);
  const muted = useAppStore((s) => s.muted);
  const setMuted = useAppStore((s) => s.setMuted);
  const toast = useAppStore((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useAppStore.getState().clearToast(), TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);
  const command = useCallback((cmd: BattleCommand) => {
    setPreview(null);
    const events: readonly DomainEvent[] = gameStore.getState().dispatch({ type: 'battle', command: cmd });
    const denied = events.find((e) => e.type === 'denied');
    if (denied?.type === 'denied') useAppStore.getState().showToast('Not now', denied.reason);
  }, []);
  const foes = foesLabel(battle.combatants.filter((c) => c.side === 'enemies').map((c) => c.name));
  const where = MANIFEST.arenas[battle.arena]?.name;

  return (
    <div className={styles.root} data-testid="battle-hud" data-phase={battle.phase} data-outcome={outcome ?? ''}>
      <header className={styles.top}>
        <div className={styles.plaque} data-testid="battle-plaque">
          <span className={styles.plaqueTag}>
            {CONTEXT_LABEL[battle.context] ?? battle.context}
            {battle.lethal ? ' · to the death' : ''}
          </span>
          <span className={styles.plaqueName}>{foes}</span>
          {where ? <span className={styles.plaqueWhere}>{where}</span> : null}
        </div>
        <Timeline battle={battle} preview={preview} />
        <button type="button" className={styles.sound} onClick={() => setMuted(!muted)} aria-pressed={!muted} data-testid="battle-sound">
          {muted ? 'Sound off' : 'Sound on'}
        </button>
      </header>
      {toast ? (
        <div key={toast.id} className={styles.toast} role="status" data-testid="battle-toast">
          {toast.text}
        </div>
      ) : null}
      {outcome ? (
        <div className={`${styles.result} ${styles[outcome]}`} role="status" data-testid="battle-result">
          <span className={styles.resultGlyph}>{RESULT[outcome].glyph}</span>
          <span>{RESULT[outcome].text}</span>
        </div>
      ) : (
        <CommandPanel battle={battle} target={target} onTarget={setTarget} onPreview={setPreview} onCommand={command} />
      )}
    </div>
  );
}
