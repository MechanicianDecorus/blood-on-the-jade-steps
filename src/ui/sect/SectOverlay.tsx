/**
 * @module ui/sect/SectOverlay
 * Mounts the Living Sect's panels (docs/08 M5) and routes the run's events to
 * them: examining a stall opens its trade modal, an appraiser's table its
 * appraisal tab, a chore post, the sparring ring or the trail the activity
 * picker; a dialogue, an eavesdrop, an appraisal or a ruling becomes what that
 * NPC "said" on its card. Also the expedition tracker and the merit-board
 * button. Reads perceived state and events only.
 */
import { useEffect } from 'react';
import type { DomainEvent, InteractableId, NpcId } from '../../core/schema/index.ts';
import { gameContent, gameStore, useAppStore } from '../store.ts';
import { ActivityPicker } from './ActivityPicker.tsx';
import { ExpeditionTracker } from './ExpeditionTracker.tsx';
import { NpcCard } from './NpcCard.tsx';
import { usePanelStore } from './panelStore.ts';
import { RivalLedger } from './RivalLedger.tsx';
import styles from './Sect.module.css';
import { TradeModal } from './TradeModal.tsx';

const PICKER_ACTIVITIES = new Set(['sect_chore', 'formal_spar', 'expedition']);
const SITES = new Set<string>(Object.values(gameContent.sabotage).map((s) => s.site));
/** An appraiser's table → the appraiser who sits there. */
const TABLES = new Map<string, NpcId>(gameContent.npcs.all.flatMap((n) => (n.appraiser ? [[n.appraiser.table, n.id] as const] : [])));

function interactable(id: InteractableId) {
  for (const z of gameContent.zones.all) {
    const obj = z.interactables.find((o) => o.id === id);
    if (obj) return obj;
  }
  return undefined;
}

/** What one event does to the panels. Exported for tests. */
export function routeEvent(e: DomainEvent): void {
  const panels = usePanelStore.getState();
  switch (e.type) {
    case 'examined': {
      if (!e.available) return;
      const obj = interactable(e.target);
      if (!obj) return;
      if (obj.kind === 'stall' && obj.merchant) return panels.open({ kind: 'trade', npc: obj.merchant, tab: 'buy' });
      const appraiser = TABLES.get(obj.id);
      if (appraiser) return panels.open({ kind: 'trade', npc: appraiser, tab: 'appraise' });
      if ((obj.activity && PICKER_ACTIVITIES.has(obj.activity)) || SITES.has(obj.id)) return panels.open({ kind: 'activity', target: obj.id });
      return;
    }
    case 'dialogue': {
      const tree = gameContent.dialogues.find(e.tree);
      const node = tree?.nodes[e.node];
      if (!tree || !node) return;
      panels.say(tree.npc, [node.text]);
      if (panels.panel?.kind !== 'npc' || panels.panel.npc !== tree.npc) panels.open({ kind: 'npc', npc: tree.npc });
      return;
    }
    case 'eavesdropped':
      return panels.say(e.npc, [...e.lines, ...(e.noticed ? ['They glance your way. You were noticed.'] : [])]);
    case 'accused':
      return panels.say(e.judge, [e.upheld ? 'The judge weighs your evidence, and rules for you.' : 'The judge hears you out, and finds the evidence wanting.']);
    case 'scrutiny': {
      if (e.by !== 'self') return panels.say(e.by, [e.text]);
      const open = panels.panel;
      if (open && (open.kind === 'trade' || open.kind === 'npc')) return panels.say(open.npc, [e.text]);
      useAppStore.getState().showToast('A closer look', e.text);
      return;
    }
    case 'zone_entered':
      return panels.close();
    default:
      return;
  }
}

function useEventRouting(): void {
  useEffect(() => {
    let seen = gameStore.getState().eventSeq;
    return gameStore.subscribe((s) => {
      if (s.eventSeq === seen) return;
      const fresh = s.events.filter((x) => x.seq > seen);
      seen = s.eventSeq;
      for (const { event } of fresh) routeEvent(event);
    });
  }, []);
}

export function SectOverlay() {
  const panel = usePanelStore((s) => s.panel);
  const open = usePanelStore((s) => s.open);
  const close = usePanelStore((s) => s.close);
  useEventRouting();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [close]);
  return (
    <>
      <button type="button" className={styles.ledgerBtn} onClick={() => (panel?.kind === 'ledger' ? close() : open({ kind: 'ledger' }))} data-testid="open-ledger">
        Merit board
      </button>
      <ExpeditionTracker />
      {panel?.kind === 'npc' && <NpcCard npc={panel.npc} />}
      {panel?.kind === 'trade' && <TradeModal npc={panel.npc} tab={panel.tab} />}
      {panel?.kind === 'activity' && <ActivityPicker target={panel.target} />}
      {panel?.kind === 'ledger' && <RivalLedger />}
    </>
  );
}
