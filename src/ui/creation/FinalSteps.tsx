/**
 * @module ui/creation/FinalSteps
 * Creation steps 5–7 (docs/06 §2.5, §8.3): the memory echoes the profile has
 * earned (up to three carried, each with its burden, and a live readout of the
 * starting Heart Demon they cost; the rest as silhouettes naming what earns
 * them) and an heirloom (M7: from the profile); the name and the seed;
 * and the confirmation, which lists every problem left and begins the month.
 */
import { carriedBurden, NAME_MAX_LENGTH } from '../../core/character/creation.ts';
import { ECHO_CARRY_SLOTS } from '../../core/constants.ts';
import { gameContent } from '../store.ts';
import styles from './Creation.module.css';
import { useCreationStore } from './creationStore.ts';
import { ATTRIBUTE_LABEL, ELEMENT_GLYPH, Silhouette } from './OriginRootSteps.tsx';
import type { CreationPreview } from './preview.ts';
import { ATTRIBUTES, type DaoEchoDef } from '../../core/schema/index.ts';
import { ATTRIBUTE_BASE } from '../../core/constants.ts';

/** What a memory echo brings into the life, in a line. */
function grantLine(e: DaoEchoDef): string {
  return e.grants
    .map((g) => {
      if (g.kind === 'knowledge') {
        const k = gameContent.knowledge.find(g.knowledge);
        return k ? `${k.name}: ${k.text}` : g.knowledge;
      }
      if (g.kind === 'clues') return `Every clue to the ${gameContent.qiyu.find(g.qiyu)?.name ?? 'Qiyu'}, known from Day 1`;
      return '';
    })
    .filter(Boolean)
    .join(' ');
}

export function EchoStep() {
  const { draft, meta, patch } = useCreationStore();
  const memories = gameContent.echoes.all.filter((e) => e.kind === 'memory');
  const carried = draft.carriedEchoes;
  const toggle = (id: (typeof carried)[number]) =>
    patch({ carriedEchoes: carried.includes(id) ? carried.filter((x) => x !== id) : [...carried, id].slice(-ECHO_CARRY_SLOTS) });
  const heirlooms = meta.heirlooms;
  const { burden, heartDemon } = carriedBurden(carried, gameContent);
  return (
    <div>
      <p className={styles.lead}>
        Memories from past lives on the Wheel. Carry up to {ECHO_CARRY_SLOTS}; each weighs on the heart. One light memory is free.
      </p>
      <div className={styles.burden} data-testid="echo-burden" data-burden={burden} data-heart-demon={heartDemon}>
        <span>
          Carried {carried.length}/{ECHO_CARRY_SLOTS}
        </span>
        <span>Burden {burden}</span>
        <strong className={heartDemon > 0 ? styles.harm : ''}>
          {heartDemon > 0 ? `Heart Demon starts at ${heartDemon}` : 'The heart starts quiet'}
        </strong>
      </div>
      <div className={styles.grid}>
        {memories.map((e) =>
          meta.echoes.includes(e.id) ? (
            <button
              key={e.id}
              type="button"
              className={`${styles.option} ${carried.includes(e.id) ? styles.chosen : ''}`}
              onClick={() => toggle(e.id)}
              aria-pressed={carried.includes(e.id)}
              data-testid={`echo-${e.id}`}
            >
              <span className={styles.cost}>Burden {e.burden}</span>
              <strong className={styles.optionName}>{e.name}</strong>
              <p className={styles.desc}>{grantLine(e)}</p>
            </button>
          ) : (
            <Silhouette key={e.id} hint={`Earned in a past life: ${e.trigger}`} testid={`echo-${e.id}`} />
          ),
        )}
      </div>
      <h3 className={styles.sub}>Heirloom</h3>
      {heirlooms.length === 0 ? (
        <p className={styles.muted} data-testid="no-heirloom">
          Nothing has come down the Wheel to you yet. You arrive with what this life gave you.
        </p>
      ) : (
        <div className={styles.picks} data-testid="heirlooms">
          {[null, ...heirlooms].map((id) => {
            const item = id ? gameContent.items.find(id) : undefined;
            return (
              <button
                key={id ?? 'none'}
                type="button"
                className={`${styles.element} ${draft.heirloom === id ? styles.chosen : ''}`}
                onClick={() => patch({ heirloom: id })}
                aria-pressed={draft.heirloom === id}
                title={item?.description}
                data-testid={`heirloom-${id ?? 'none'}`}
              >
                {id ? (item?.name ?? id) : 'None'}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Six letters and digits for a fresh seed (presentation randomness: never the run's RNG). */
function freshSeed(): string {
  return `jade-${Math.floor(Math.random() * 1e6)
    .toString()
    .padStart(6, '0')}`;
}

export function NameStep() {
  const { draft, patch } = useCreationStore();
  return (
    <div className={styles.form}>
      <label>
        <span>Name</span>
        <input
          type="text"
          value={draft.name}
          maxLength={NAME_MAX_LENGTH}
          placeholder="What the sect will call you"
          onChange={(e) => patch({ name: e.target.value })}
          data-testid="creation-name"
          autoFocus
        />
      </label>
      <label>
        <span>Seed</span>
        <input type="text" value={draft.seed} onChange={(e) => patch({ seed: e.target.value.trim() })} data-testid="creation-seed" spellCheck={false} />
        <button type="button" className={styles.ghost} onClick={() => patch({ seed: freshSeed() })} data-testid="creation-reseed">
          Another fate
        </button>
      </label>
      <p className={styles.muted}>The seed fixes the month: its weather, its rivals’ fortunes, every roll of the dice.</p>
    </div>
  );
}

export function ConfirmStep({ preview, begin }: { preview: CreationPreview; begin: () => void }) {
  const { draft } = useCreationStore();
  const origin = gameContent.origins.find(draft.origin);
  const root = gameContent.roots.find(draft.root);
  const traits = draft.traits.map((t) => gameContent.traits.find(t)?.name ?? t);
  const attrs = ATTRIBUTES.map((a) => `${ATTRIBUTE_LABEL[a]} ${ATTRIBUTE_BASE + (draft.attributeSpend[a] ?? 0) + (origin?.attributeBonus[a] ?? 0)}`);
  return (
    <div data-testid="creation-summary">
      <dl className={styles.summary}>
        <dt>Name</dt>
        <dd>{draft.name.trim() || '—'}</dd>
        <dt>Origin</dt>
        <dd>{origin?.name}</dd>
        <dt>Spirit Root</dt>
        <dd>
          {root?.name} {draft.rootElements.map((e) => ELEMENT_GLYPH[e]).join('')}
        </dd>
        <dt>Attributes</dt>
        <dd>{attrs.join(' · ')}</dd>
        <dt>Traits</dt>
        <dd>{traits.length > 0 ? traits.join(' · ') : 'None'}</dd>
        <dt>Echoes</dt>
        <dd>{draft.carriedEchoes.length > 0 ? draft.carriedEchoes.map((e) => gameContent.echoes.find(e)?.name ?? e).join(' · ') : 'None carried'}</dd>
        <dt>Seed</dt>
        <dd>
          <code>{draft.seed}</code>
        </dd>
      </dl>
      {preview.problems.length > 0 ? (
        <ul className={styles.problems} data-testid="creation-problems">
          {preview.problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : (
        <p className={styles.ready}>Nothing stands in the way. The gate is open.</p>
      )}
      <button type="button" className={styles.begin} onClick={begin} disabled={preview.problems.length > 0} data-testid="creation-begin">
        Begin the month
      </button>
    </div>
  );
}
