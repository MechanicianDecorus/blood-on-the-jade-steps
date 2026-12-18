/**
 * @module core/scrutiny/perceiveWorld
 * The Perception Firewall for the Living Sect (docs/01 §4.1, docs/03 §5–6):
 *
 *   world.traces     only traces the disciple found (evidence: actor, method,
 *                    the tell) or senses (suspicion: the site and a vague line,
 *                    never the actor or method); undiscovered traces never
 *   world.present    NPCs standing in the disciple's zone, with what they are doing
 *   merchants        each market's wares as perceived items with their prices;
 *                    flaws, bribes and pending sabotage never
 *   rivals           the board's apparent merit (falsified credits included);
 *                    falsifiedMerit, lastAction, sabotage counts, paranoia never
 */
import { currentTimeSlot } from '../run/selectors.ts';
import type {
  AppraisalVerdict,
  ContentDB,
  InteractableId,
  MerchantProfile,
  NpcId,
  PerceivedItem,
  RunSaveState,
  SabotageMethod,
  TilePos,
  ZoneId,
} from '../schema/index.ts';
import { buyPrice, sellPrice } from '../world/merchants.ts';
import { findInteractable } from '../world/zones.ts';

export interface PerceivedTrace {
  readonly id: string;
  readonly status: 'evidence' | 'suspicion' | 'spent';
  readonly zone: ZoneId;
  readonly site: InteractableId;
  readonly siteName: string;
  /** The tell (evidence) or the vague unease (suspicion). */
  readonly text: string;
  /** Evidence only: who left it and what they did. */
  readonly actor: NpcId | null;
  readonly method: SabotageMethod | null;
}

export interface PerceivedPresence {
  readonly npc: NpcId;
  readonly name: string;
  readonly at: TilePos;
  readonly doing: string;
  /** Something worth overhearing is being said (an eavesdrop is possible). */
  readonly eavesdrop: boolean;
}

export interface PerceivedWare {
  readonly index: number;
  readonly item: PerceivedItem;
  readonly price: number;
}

export interface PerceivedMarket {
  readonly npc: NpcId;
  readonly name: string;
  readonly market: MerchantProfile['market'];
  readonly currency: MerchantProfile['currency'];
  readonly openNow: boolean;
  readonly wares: readonly PerceivedWare[];
  /** What the merchant pays for each of the disciple's things it buys (instance id → price). */
  readonly offers: Readonly<Record<string, number>>;
}

export type PerceiveItemFn = (inst: RunSaveState['inventory']['items'][number], content: ContentDB) => PerceivedItem;

export function perceiveTraces(run: RunSaveState, content: ContentDB): PerceivedTrace[] {
  return run.world.traces
    .filter((t) => t.discovered || t.suspected)
    .map((t) => ({
      id: t.id,
      status: t.spent ? 'spent' : t.discovered ? 'evidence' : 'suspicion',
      zone: t.zone,
      site: t.site,
      siteName: findInteractable(content, t.site)?.obj.name ?? t.site,
      text: t.discovered ? t.check.reveal : t.check.suspicion,
      actor: t.discovered ? t.actor : null,
      method: t.discovered ? t.method : null,
    }));
}

export function perceivePresence(run: RunSaveState, content: ContentDB): PerceivedPresence[] {
  const zone = run.world.location.zone;
  return run.world.present
    .filter((p) => p.zone === zone)
    .map((p) => ({
      npc: p.npc,
      name: content.npcs.find(p.npc)?.name ?? p.npc,
      at: { x: p.at.x, y: p.at.y },
      doing: p.doing,
      eavesdrop: p.eavesdrop,
    }));
}

export function perceiveMarkets(run: RunSaveState, content: ContentDB, perceiveItem: PerceiveItemFn): PerceivedMarket[] {
  const slot = currentTimeSlot(run);
  const markets: PerceivedMarket[] = [];
  for (const npc of content.npcs.all) {
    const profile = npc.merchant;
    if (!profile) continue;
    const stock = run.world.merchants[npc.id]?.stock ?? [];
    const offers: Record<string, number> = {};
    for (const inst of run.inventory.items) {
      const price = inst.bound ? 0 : sellPrice(run, content, profile, inst.def);
      if (price > 0) offers[inst.id] = price;
    }
    markets.push({
      npc: npc.id,
      name: npc.name,
      market: profile.market,
      currency: profile.currency,
      openNow: profile.open.includes(slot),
      wares: stock.map((inst, index) => ({ index, item: perceiveItem(inst, content), price: buyPrice(run, content, profile, inst.def) })),
      offers,
    });
  }
  return markets;
}

/** Told verdicts of the disciple's own looks at sites, traces and rivals. */
export function perceiveLooks(run: RunSaveState): Readonly<Record<string, { readonly slot: number; readonly verdict: AppraisalVerdict }>> {
  return Object.fromEntries(Object.entries(run.world.looked).map(([k, v]) => [k, { slot: v.slot, verdict: v.verdict }]));
}
