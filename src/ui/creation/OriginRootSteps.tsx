/**
 * @module ui/creation/OriginRootSteps
 * Creation steps 1–2 (docs/06 §2.1–§2.2): the six origins, locked ones as
 * silhouettes with the hint that opens them; the spirit roots, with element
 * picks for the roots that take them. Writes only to the creation draft.
 */
import { isUnlocked, unlockHint } from '../../core/character/creation.ts';
import { ELEMENTS, type Attribute, type Element, type Faction, type OriginDef, type SpiritRootDef } from '../../core/schema/index.ts';
import { gameContent } from '../store.ts';
import styles from './Creation.module.css';
import { useCreationStore } from './creationStore.ts';

export const ATTRIBUTE_LABEL: Readonly<Record<Attribute, string>> = {
  constitution: 'Constitution',
  agility: 'Agility',
  spirit: 'Spirit',
  comprehension: 'Comprehension',
  willpower: 'Willpower',
};

export const ELEMENT_GLYPH: Readonly<Record<string, string>> = {
  wood: '木',
  fire: '火',
  earth: '土',
  metal: '金',
  water: '水',
  lightning: '雷',
  ice: '冰',
  venom: '毒',
};

const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

export function Silhouette({ hint, testid }: { hint: string; testid: string }) {
  return (
    <div className={`${styles.option} ${styles.locked}`} data-testid={testid} aria-disabled>
      <span className={styles.shade} aria-hidden>
        ？
      </span>
      <strong className={styles.optionName}>Sealed</strong>
      <p className={styles.hint}>{hint}</p>
    </div>
  );
}

function OriginCard({ o, chosen, pick }: { o: OriginDef; chosen: boolean; pick: () => void }) {
  const bonuses = Object.entries(o.attributeBonus).map(([a, n]) => `${ATTRIBUTE_LABEL[a as Attribute]} ${signed(n)}`);
  const standing = Object.entries(o.standing).map(([f, n]) => `${gameContent.factions.find(f as Faction)?.name ?? f} ${signed(n)}`);
  const quest = o.exclusiveQuests[0] ? gameContent.quests.find(o.exclusiveQuests[0])?.name : undefined;
  return (
    <button type="button" className={`${styles.option} ${chosen ? styles.chosen : ''}`} onClick={pick} aria-pressed={chosen} data-testid={`origin-${o.id}`}>
      <span className={styles.epithet}>{o.epithet}</span>
      <strong className={styles.optionName}>{o.name}</strong>
      <p className={styles.desc}>{o.description}</p>
      <span className={styles.facts}>
        {bonuses.join(' · ')}
        {` · ${o.startingSpiritStones} stones`}
      </span>
      {standing.length > 0 && <span className={styles.facts}>{standing.join(' · ')}</span>}
      {quest && <span className={styles.quest}>Your own thread: {quest}</span>}
    </button>
  );
}

export function OriginStep() {
  const { draft, meta, patch } = useCreationStore();
  return (
    <div className={styles.grid}>
      {gameContent.origins.all.map((o) =>
        isUnlocked(o.unlock, o.id, meta.unlockedOrigins, meta, draft) ? (
          <OriginCard key={o.id} o={o} chosen={draft.origin === o.id} pick={() => patch({ origin: o.id })} />
        ) : (
          <Silhouette key={o.id} hint={unlockHint(o.unlock, gameContent)} testid={`origin-${o.id}`} />
        ),
      )}
    </div>
  );
}

function RootCard({ r, chosen, pick }: { r: SpiritRootDef; chosen: boolean; pick: () => void }) {
  const fixed = r.fixedElements.map((e) => ELEMENT_GLYPH[e] ?? e).join('');
  return (
    <button type="button" className={`${styles.option} ${chosen ? styles.chosen : ''}`} onClick={pick} aria-pressed={chosen} data-testid={`root-${r.id}`}>
      <span className={styles.epithet}>{r.hanzi}</span>
      <strong className={styles.optionName}>{r.name}</strong>
      <span className={styles.facts}>
        Cultivation ×{r.cultivationSpeed} · affinity ×{r.rootAffinity} · off-element ×{r.offAffinity}
      </span>
      <span className={styles.facts}>
        {r.elementPicks > 0 ? `Choose ${r.elementPicks} element${r.elementPicks > 1 ? 's' : ''}` : `Elements: ${fixed}`}
        {r.breakthroughTierDelta !== 0 ? ` · breakthroughs ${signed(r.breakthroughTierDelta)} tier` : ''}
      </span>
    </button>
  );
}

export function RootStep() {
  const { draft, meta, patch, toggleElement } = useCreationStore();
  const root = gameContent.roots.find(draft.root);
  const choose = (r: SpiritRootDef) => patch({ root: r.id, rootElements: draft.rootElements.slice(0, r.elementPicks) });
  return (
    <>
      <div className={styles.grid}>
        {gameContent.roots.all.map((r) =>
          isUnlocked(r.unlock, r.id, meta.unlockedRoots, meta, draft) ? (
            <RootCard key={r.id} r={r} chosen={draft.root === r.id} pick={() => choose(r)} />
          ) : (
            <Silhouette key={r.id} hint={unlockHint(r.unlock, gameContent)} testid={`root-${r.id}`} />
          ),
        )}
      </div>
      {root && root.elementPicks > 0 && (
        <div className={styles.picks} data-testid="element-picks">
          <span>
            Elements ({draft.rootElements.length}/{root.elementPicks}):
          </span>
          {ELEMENTS.map((e: Element) => (
            <button
              key={e}
              type="button"
              className={`${styles.element} ${draft.rootElements.includes(e) ? styles.chosen : ''}`}
              aria-pressed={draft.rootElements.includes(e)}
              onClick={() => toggleElement(e, root.elementPicks)}
              data-testid={`element-${e}`}
            >
              <span className={styles.glyph}>{ELEMENT_GLYPH[e]}</span> {e}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
