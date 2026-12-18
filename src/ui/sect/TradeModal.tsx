/**
 * @module ui/sect/TradeModal
 * Trade & Appraisal (docs/03 §4, docs/06 §4, docs/08 M5). Three tabs over one
 * merchant or appraiser: Buy (the wares as perceived: name, tier, the told
 * verdict, the price; a free closer look before paying), Sell (what this
 * market pays for each thing the disciple carries) and Appraise (pay the
 * appraiser's fee in stones or a favour; the verdict shown is the one they
 * TOLD, which a bribed appraiser may have inverted). Perceived state only.
 */
import type { GameCommand, NpcId, PerceivedItem } from '../../core/schema/index.ts';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { gameContent, gameStore } from '../store.ts';
import { usePanelStore, type TradeTab } from './panelStore.ts';
import styles from './Sect.module.css';

const CURRENCY = { spirit_stones: 'stones', merit: 'merit' } as const;

const VERDICT_TEXT: Readonly<Record<PerceivedItem['verdict'], string>> = {
  unexamined: 'unexamined',
  appears_genuine: 'appears genuine',
  suspicious: 'suspicious',
  flawed: 'flawed',
};

function Verdict({ item }: { item: PerceivedItem }) {
  const cls = item.verdict === 'suspicious' ? styles.suspicious : item.verdict === 'flawed' ? styles.flawed : '';
  return (
    <div className={`${styles.verdict} ${cls}`} data-verdict={item.verdict}>
      {VERDICT_TEXT[item.verdict]}
      {item.knownTells.length > 0 ? ` · ${item.knownTells.join(' ')}` : item.suspicions.length > 0 ? ` · ${item.suspicions.join(' ')}` : ''}
    </div>
  );
}

export function TradeModal({ npc, tab }: { npc: NpcId; tab: TradeTab }) {
  const view = usePerceivedRun();
  const open = usePanelStore((s) => s.open);
  const close = usePanelStore((s) => s.close);
  const said = usePanelStore((s) => (s.said?.npc === npc ? s.said.lines : null));
  if (!view) return null;
  const def = gameContent.npcs.get(npc);
  const market = view.world.markets.find((m) => m.npc === npc);
  const appraiser = def.appraiser;
  const run = (cmd: GameCommand) => () => void gameStore.getState().dispatch(cmd);
  const tabs: TradeTab[] = [...(market ? (['buy', 'sell'] as const) : []), ...(appraiser ? (['appraise'] as const) : [])];
  const unit = market ? CURRENCY[market.currency] : 'stones';

  return (
    <section className={styles.modal} data-testid="trade-modal" data-npc={npc} data-tab={tab}>
      <div className={styles.head}>
        <span className={styles.hanzi}>{def.hanzi}</span>
        <span className={styles.name}>{def.name}</span>
        <span className={styles.sub}>{def.title}</span>
        <button type="button" className={styles.close} onClick={close} aria-label="Close">
          ✕
        </button>
      </div>
      <div className={styles.small}>
        You carry {view.inventory.spiritStones} stones · {view.merit.net} merit
        {market && !market.openNow ? ' · the stall is shut at this hour' : ''}
      </div>
      <div className={styles.tabs}>
        {tabs.map((t) => (
          <button key={t} type="button" className={t === tab ? styles.tabOn : styles.tab} onClick={() => open({ kind: 'trade', npc, tab: t })} data-testid={`tab-${t}`}>
            {t === 'buy' ? 'Buy' : t === 'sell' ? 'Sell' : 'Appraise'}
          </button>
        ))}
      </div>
      {said && (
        <div className={styles.said} data-testid="trade-said">
          {said.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}

      {tab === 'buy' && market && (
        <table className={styles.table} data-testid="wares">
          <tbody>
            {market.wares.length === 0 && (
              <tr>
                <td className={styles.small}>Nothing left on the counter today.</td>
              </tr>
            )}
            {market.wares.map((w) => (
              <tr key={`${w.index}:${w.item.id}`} data-ware={w.item.def}>
                <td>
                  {w.item.name} <span className={styles.small}>· tier {w.item.tier}</span>
                  <Verdict item={w.item} />
                </td>
                <td className={styles.price}>
                  {w.price} {unit}
                </td>
                <td>
                  <button type="button" className={styles.btn} onClick={run({ type: 'scrutinize', target: { kind: 'stock', merchant: npc, index: w.index } })} data-testid="look-ware">
                    Look
                  </button>{' '}
                  <button type="button" className={styles.btn} disabled={!market.openNow} onClick={run({ type: 'buy', merchant: npc, index: w.index })} data-testid="buy-ware">
                    Buy
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'sell' && market && (
        <table className={styles.table} data-testid="offers">
          <tbody>
            {view.inventory.items.map((item) => {
              const offer = market.offers[item.id];
              return (
                <tr key={item.id}>
                  <td>
                    {item.name}
                    {item.qty > 1 ? ` ×${item.qty}` : ''}
                    <Verdict item={item} />
                  </td>
                  <td className={styles.price}>{offer ? `${offer} ${unit}` : '—'}</td>
                  <td>
                    <button type="button" className={styles.btn} disabled={!offer || !market.openNow} onClick={run({ type: 'sell', merchant: npc, item: item.id })}>
                      Sell
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {tab === 'appraise' && appraiser && (
        <>
          <div className={styles.small}>
            Judges {appraiser.domains.join(', ')} goods · fee {appraiser.feeSpiritStones > 0 ? `${appraiser.feeSpiritStones} stones` : ''}
            {appraiser.feeSpiritStones > 0 && appraiser.feeFavor > 0 ? ' or ' : ''}
            {appraiser.feeFavor > 0 ? `${appraiser.feeFavor} favour` : ''}
            {appraiser.feeSpiritStones === 0 && appraiser.feeFavor === 0 ? 'none' : ''}
          </div>
          <table className={styles.table} data-testid="appraise-items">
            <tbody>
              {view.inventory.items.map((item) => (
                <tr key={item.id} data-item={item.id}>
                  <td>
                    {item.name}
                    <Verdict item={item} />
                  </td>
                  <td>
                    <button
                      type="button"
                      className={styles.btn}
                      disabled={appraiser.feeFavor > 0 && appraiser.feeSpiritStones === 0}
                      onClick={run({ type: 'request_appraisal', appraiser: npc, item: item.id, payWith: 'spirit_stones' })}
                      data-testid="appraise-stones"
                    >
                      Pay stones
                    </button>{' '}
                    {appraiser.feeFavor > 0 && (
                      <button type="button" className={styles.btn} onClick={run({ type: 'request_appraisal', appraiser: npc, item: item.id, payWith: 'favor' })}>
                        Call a favour
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}
