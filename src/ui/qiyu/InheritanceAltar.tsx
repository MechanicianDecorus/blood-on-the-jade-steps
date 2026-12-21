/**
 * @module ui/qiyu/InheritanceAltar
 * The Inheritance Altar (docs/04 §8.3, docs/08 M7): after the trial is passed
 * (and its result screen dismissed) the run waits on `inheritance_choice`; the
 * altar offers the Qiyu's three gifts and `choose_inheritance` takes one. What
 * each gift is comes from content (names, descriptions, the manual's arts),
 * never from hidden truth.
 */
import type { InheritanceReward } from '../../core/schema/index.ts';
import { usePerceivedRun } from '../bridge/selectors.ts';
import { gameContent, gameStore, useMinigameDriver } from '../store.ts';
import styles from './Qiyu.module.css';

interface Gift {
  readonly kind: InheritanceReward['kind'];
  readonly label: string;
  readonly name: string;
  readonly lines: readonly string[];
}

const KIND_LABEL: Readonly<Record<InheritanceReward['kind'], string>> = {
  manual: 'Cultivation Manual',
  relic: 'Bound Relic',
  forbidden_art: 'Forbidden Art',
};

function giftOf(r: InheritanceReward): Gift {
  switch (r.kind) {
    case 'manual': {
      const m = gameContent.manuals.find(r.manual);
      const arts = gameContent.techniques.all.filter((t) => t.manual === r.manual);
      return {
        kind: r.kind,
        label: KIND_LABEL[r.kind],
        name: m?.name ?? r.manual,
        lines: [...arts.map((t) => `${t.name}: ${t.description}`), 'Learning it steadies an impure foundation (−20).'],
      };
    }
    case 'relic': {
      const item = gameContent.items.find(r.item);
      return { kind: r.kind, label: KIND_LABEL[r.kind], name: item?.name ?? r.item, lines: [item?.description ?? '', 'Worn at once in a free relic slot.'] };
    }
    case 'forbidden_art': {
      const t = gameContent.techniques.find(r.technique);
      return { kind: r.kind, label: KIND_LABEL[r.kind], name: t?.name ?? r.technique, lines: [t?.description ?? '', 'Slots in any stance. The reflection keeps watch.'] };
    }
  }
}

export function giftsOf(qiyu: string): Gift[] {
  return (gameContent.qiyu.find(qiyu)?.rewards ?? []).map(giftOf);
}

export function InheritanceAltar() {
  const view = usePerceivedRun();
  const outcome = useMinigameDriver((s) => s.outcome);
  const p = view?.pending;
  if (!view || view.ended || p?.kind !== 'inheritance_choice' || outcome) return null;
  const take = (reward: number) => () => void gameStore.getState().dispatch({ type: 'choose_inheritance', reward });
  return (
    <div className={styles.altarBackdrop} data-testid="altar">
      <section className={styles.altar} role="dialog" aria-modal="true" aria-labelledby="altar-title">
        <header>
          <h2 id="altar-title">The Inheritance Altar</h2>
          <p>The drowned saint’s reflection kneels across the water with three gifts. Take one; the water keeps the others.</p>
        </header>
        <div className={styles.gifts}>
          {giftsOf(p.qiyu).map((g, i) => (
            <button key={g.name} type="button" className={styles.gift} data-kind={g.kind} onClick={take(i)} data-testid={`altar-gift-${i}`} autoFocus={i === 0}>
              <span className={styles.giftKind}>{g.label}</span>
              <h3>{g.name}</h3>
              <ul>
                {g.lines.filter(Boolean).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <span className={styles.giftCta}>Take this gift</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
