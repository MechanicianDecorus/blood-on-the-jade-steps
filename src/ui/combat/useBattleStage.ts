/**
 * @module ui/combat/useBattleStage
 * What the battle stage shows (docs/05 §9, docs/08 M3). While a battle runs:
 * the perceived battle and the last dispatch's battle events as one batch for
 * the scene to choreograph. The core ends a battle in the same command as the
 * final blow, so when it ends the stage holds the last perceived battle for a
 * moment (the blow lands, the defeated fade, the result is called) before the
 * ink wash hands back to the diorama. Under `freeze=1` there is no hold.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PerceivedBattle } from '../../core/scrutiny/perceiveBattle.ts';
import type { BattleEvent, DomainEvent } from '../../core/schema/index.ts';
import type { BattleBatch } from '../../engine/battle/BattleScene.tsx';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { useGameStore } from '../store.ts';

/** How long the finished fight stays on stage. */
export const RESULT_HOLD_MS = 2200;

export type BattleOutcome = 'victory' | 'defeat' | 'fled';

export interface BattleStageView {
  readonly battle: PerceivedBattle;
  readonly batch: BattleBatch | null;
  /** Set while the finished fight is held on stage. */
  readonly outcome: BattleOutcome | null;
}

function battleEvents(events: readonly DomainEvent[]): BattleEvent[] {
  return events.flatMap((e) => (e.type === 'battle' ? [e.event] : []));
}

export function useBattleStage(frozen: boolean): BattleStageView | null {
  const view = usePerceivedRun();
  const lastEvents = useGameStore((s) => s.lastEvents);
  const eventSeq = useGameStore((s) => s.eventSeq);
  const live = view?.battle ?? null;
  /** The last live battle, kept for the result hold. */
  const last = useRef<PerceivedBattle | null>(null);
  const [expired, setExpired] = useState(-1);

  const batch = useMemo<BattleBatch | null>(() => {
    const events = battleEvents(lastEvents);
    return events.length > 0 ? { seq: eventSeq, events } : null;
  }, [lastEvents, eventSeq]);

  const ended = lastEvents.find((e) => e.type === 'battle_ended');
  const outcome = ended?.type === 'battle_ended' ? ended.outcome : null;
  const holding = !live && !frozen && outcome !== null && last.current !== null && expired !== eventSeq;

  useEffect(() => {
    if (live) last.current = live;
  }, [live]);
  useEffect(() => {
    if (!holding) return;
    const t = setTimeout(() => {
      last.current = null;
      setExpired(eventSeq);
    }, RESULT_HOLD_MS);
    return () => clearTimeout(t);
  }, [holding, eventSeq]);

  if (live) return { battle: live, batch, outcome: null };
  if (holding && last.current && outcome) return { battle: last.current, batch, outcome };
  return null;
}
