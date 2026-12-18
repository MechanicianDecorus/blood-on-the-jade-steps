/**
 * @module ui/sect/NpcCard
 * An NPC's card (docs/03 §6, docs/08 M5): who they are and what they are doing,
 * what they last said, and what the disciple can do with them right now: talk,
 * eavesdrop (within three tiles, when something worth hearing is said), take a
 * closer look at a rival's weapon, trade, ask for an appraisal, seek treatment
 * (⧗) or lay evidence before a judge. Reads the perceived run only.
 */
import { SETBACK_KINDS, type GameCommand, type NpcId, type SetbackKind } from '../../core/schema/index.ts';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { gameContent, gameStore } from '../store.ts';
import { usePanelStore } from './panelStore.ts';
import styles from './Sect.module.css';

const SETBACK_LABEL: Readonly<Record<SetbackKind, string>> = {
  qi_deviation: 'Qi deviation',
  meridian_damage: 'Meridian damage',
  pill_toxicity: 'Pill toxicity',
  impure_foundation: 'Impure foundation',
  heart_demon: 'Heart demon',
  injury: 'Injury',
};

/** Setbacks this NPC treats (their SetbackDef cures name them). */
export function treats(npc: NpcId): SetbackKind[] {
  return SETBACK_KINDS.filter((k) => gameContent.setbacks.find(k)?.cures.some((c) => c.kind === 'treatment' && c.npc === npc));
}

export function NpcCard({ npc }: { npc: NpcId }) {
  const view = usePerceivedRun();
  const said = usePanelStore((s) => (s.said?.npc === npc ? s.said.lines : null));
  const open = usePanelStore((s) => s.open);
  const close = usePanelStore((s) => s.close);
  if (!view) return null;
  const def = gameContent.npcs.get(npc);
  const here = view.world.present.find((p) => p.npc === npc);
  const rival = view.rivals.find((r) => r.id === npc);
  const market = view.world.markets.find((m) => m.npc === npc);
  const run = (cmd: GameCommand) => () => void gameStore.getState().dispatch(cmd);
  const evidence = def.judge ? view.world.evidence.filter((t) => t.status === 'evidence' && t.actor !== null) : [];
  const cures = treats(npc);

  return (
    <section className={styles.card} data-testid="npc-card" data-npc={npc}>
      <div className={styles.head}>
        <span className={styles.hanzi}>{def.hanzi}</span>
        <span className={styles.name}>{def.name}</span>
        <button type="button" className={styles.close} onClick={close} aria-label="Close">
          ✕
        </button>
      </div>
      <div className={styles.sub}>
        {def.title}
        {here ? ` · ${here.doing}` : ' · not here now'}
        {rival ? ` · Layer ${rival.layer}, merit ${rival.merit} on the board` : ''}
      </div>
      {said && (
        <div className={styles.said} data-testid="npc-said">
          {said.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}
      <div className={styles.row}>
        <button type="button" className={styles.btn} onClick={run({ type: 'talk', npc })} disabled={!here}>
          Talk
        </button>
        {here?.eavesdrop && (
          <button type="button" className={styles.btn} onClick={run({ type: 'eavesdrop', npc })} data-testid="eavesdrop">
            Eavesdrop
          </button>
        )}
        {rival && (
          <button type="button" className={styles.btn} onClick={run({ type: 'scrutinize', target: { kind: 'opponent_weapon', opponent: npc } })}>
            Look at their weapon
          </button>
        )}
        {market && (
          <button type="button" className={styles.btn} onClick={() => open({ kind: 'trade', npc, tab: 'buy' })} disabled={!market.openNow} data-testid="open-trade">
            Trade{market.openNow ? '' : ' (closed)'}
          </button>
        )}
        {def.appraiser && (
          <button type="button" className={styles.btn} onClick={() => open({ kind: 'trade', npc, tab: 'appraise' })} disabled={!here} data-testid="open-appraise">
            Ask for an appraisal
          </button>
        )}
      </div>
      {cures.length > 0 && (
        <div className={styles.row}>
          {cures.map((k) => (
            <button
              key={k}
              type="button"
              className={styles.btn}
              disabled={!here}
              onClick={run({ type: 'commit_activity', params: { activity: 'treatment', physician: npc, setback: k } })}
            >
              Treat {SETBACK_LABEL[k]}
              <span className={styles.seal}>⧗</span>
            </button>
          ))}
        </div>
      )}
      {def.judge && (
        <>
          <div className={styles.small}>{evidence.length > 0 ? 'Lay evidence before the judge:' : 'You hold no evidence to lay before them.'}</div>
          <div className={styles.row}>
            {evidence.map((t) => (
              <button
                key={t.id}
                type="button"
                className={styles.btn}
                disabled={!here}
                onClick={run({ type: 'accuse', judge: npc, rival: t.actor!, evidence: t.id })}
                title={t.text}
              >
                Accuse {gameContent.npcs.get(t.actor!).name}: {t.siteName}
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
