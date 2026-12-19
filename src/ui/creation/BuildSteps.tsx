/**
 * @module ui/creation/BuildSteps
 * Creation steps 3–4 (docs/06 §2.3–§2.4): the point-buy (every attribute
 * starts at 8, ten points to spend, 14 at most before the origin's bonus) and
 * the traits (three points; flaws refund theirs; some pairs exclude each
 * other; a sealed trait shows only its hint). Writes only to the draft.
 */
import { attributePointsLeft, isUnlocked, traitPointsLeft, unlockHint } from '../../core/character/creation.ts';
import { ATTRIBUTE_BASE, ATTRIBUTE_CREATION_MAX, ATTRIBUTE_POINTS, TRAIT_POINTS } from '../../core/constants.ts';
import { ATTRIBUTES, type Attribute, type TraitDef } from '../../core/schema/index.ts';
import { gameContent } from '../store.ts';
import styles from './Creation.module.css';
import { useCreationStore } from './creationStore.ts';
import { ATTRIBUTE_LABEL, Silhouette } from './OriginRootSteps.tsx';

const ATTRIBUTE_NOTE: Readonly<Record<Attribute, string>> = {
  constitution: 'HP, Posture, Defense; Body Tempering',
  agility: 'Speed, evasion, the duellist’s edge',
  spirit: 'Qi, Qi Attack; Pill Refining and gathering',
  comprehension: 'Insight, scripture, meridian puzzles',
  willpower: 'Qi Defense, heart demons, the long climb',
};

export function AttributeStep() {
  const { draft, patch } = useCreationStore();
  const origin = gameContent.origins.find(draft.origin);
  const left = attributePointsLeft(draft.attributeSpend);
  const set = (a: Attribute, spend: number) => patch({ attributeSpend: { ...draft.attributeSpend, [a]: spend } });
  return (
    <div>
      <p className={styles.lead} data-testid="attribute-points">
        {left} of {ATTRIBUTE_POINTS} points left · each attribute starts at {ATTRIBUTE_BASE}, at most {ATTRIBUTE_CREATION_MAX} before your origin
      </p>
      <table className={styles.attrs}>
        <tbody>
          {ATTRIBUTES.map((a) => {
            const spend = draft.attributeSpend[a] ?? 0;
            const bonus = origin?.attributeBonus[a] ?? 0;
            return (
              <tr key={a} data-testid={`attr-${a}`}>
                <th>
                  {ATTRIBUTE_LABEL[a]}
                  <small>{ATTRIBUTE_NOTE[a]}</small>
                </th>
                <td>
                  <button type="button" className={styles.step} onClick={() => set(a, spend - 1)} disabled={spend <= 0} aria-label={`Lower ${a}`} data-testid={`attr-${a}-minus`}>
                    −
                  </button>
                </td>
                <td className={styles.num}>{ATTRIBUTE_BASE + spend}</td>
                <td>
                  <button
                    type="button"
                    className={styles.step}
                    onClick={() => set(a, spend + 1)}
                    disabled={left <= 0 || ATTRIBUTE_BASE + spend >= ATTRIBUTE_CREATION_MAX}
                    aria-label={`Raise ${a}`}
                    data-testid={`attr-${a}-plus`}
                  >
                    +
                  </button>
                </td>
                <td className={styles.bonus}>{bonus ? `+${bonus} origin` : ''}</td>
                <td className={styles.total} data-testid={`attr-${a}-total`}>
                  {ATTRIBUTE_BASE + spend + bonus}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Why a trait cannot be taken now, or null. */
function blocked(t: TraitDef, picked: readonly string[], left: number): string | null {
  const clash = t.exclusiveWith.find((x) => picked.includes(x));
  if (clash) return `Cannot be taken with ${gameContent.traits.find(clash)?.name ?? clash}`;
  if (t.cost > left) return `Needs ${t.cost} point${t.cost > 1 ? 's' : ''}; ${left} left`;
  return null;
}

export function TraitStep() {
  const { draft, meta, toggleTrait } = useCreationStore();
  const left = traitPointsLeft(draft.traits, gameContent);
  const sorted = [...gameContent.traits.all].sort((a, b) => Number(a.cost < 0) - Number(b.cost < 0));
  return (
    <div>
      <p className={styles.lead} data-testid="trait-points">
        {left} of {TRAIT_POINTS} points left · a flaw refunds its points
      </p>
      <div className={styles.grid}>
        {sorted.map((t) => {
          if (!isUnlocked(t.unlock, t.id, meta.unlockedTraits, meta, draft)) {
            return <Silhouette key={t.id} hint={unlockHint(t.unlock, gameContent)} testid={`trait-${t.id}`} />;
          }
          const chosen = draft.traits.includes(t.id);
          const why = chosen ? null : blocked(t, draft.traits, left);
          return (
            <button
              key={t.id}
              type="button"
              className={`${styles.option} ${chosen ? styles.chosen : ''} ${t.cost < 0 ? styles.flaw : ''}`}
              onClick={() => toggleTrait(t.id)}
              disabled={why !== null}
              aria-pressed={chosen}
              title={why ?? undefined}
              data-testid={`trait-${t.id}`}
            >
              <span className={styles.cost}>{t.cost > 0 ? `${t.cost} pt` : `refunds ${-t.cost}`}</span>
              <strong className={styles.optionName}>{t.name}</strong>
              <p className={styles.desc}>{t.description}</p>
              {why && <span className={styles.reason}>{why}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
