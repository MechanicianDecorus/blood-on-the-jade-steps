/**
 * @module ui/sect/panelStore
 * Which Living-Sect panel is open (docs/08 M5): an NPC's card, a merchant's
 * trade and appraisal modal, the activity picker for a slot-costing spot, or
 * the rival ledger, and since M6 the journal (ui/narrative). Presentation state only; the run changes through `dispatch`.
 */
import { create } from 'zustand';
import type { InteractableId, NpcId } from '../../core/schema/index.ts';

export type TradeTab = 'buy' | 'sell' | 'appraise';
export type JournalTab = 'quests' | 'factions' | 'fate';

export type SectPanel =
  | { readonly kind: 'npc'; readonly npc: NpcId }
  | { readonly kind: 'trade'; readonly npc: NpcId; readonly tab: TradeTab }
  | { readonly kind: 'activity'; readonly target: InteractableId }
  | { readonly kind: 'ledger' }
  | { readonly kind: 'journal'; readonly tab: JournalTab };

export interface PanelState {
  readonly panel: SectPanel | null;
  /** The last thing an NPC said to the disciple (talk, eavesdrop, a ruling), shown on its card. */
  readonly said: { readonly npc: NpcId; readonly lines: readonly string[] } | null;
  open(panel: SectPanel): void;
  close(): void;
  say(npc: NpcId, lines: readonly string[]): void;
}

export const usePanelStore = create<PanelState>()((set) => ({
  panel: null,
  said: null,
  open: (panel) => set((s) => ({ panel, said: panel.kind === 'npc' && s.said?.npc === panel.npc ? s.said : null })),
  close: () => set({ panel: null, said: null }),
  say: (npc, lines) => set({ said: { npc, lines } }),
}));
