/**
 * @module ui/creation/CreationFlow
 * The creation screens (docs/06 §2, docs/08 M6) over the title's courtyard:
 * a step rail (Origin → Spirit Root → Attributes → Traits → Echoes & Heirloom
 * → Name & Seed → Confirm), the step itself, and beside it the live preview,
 * the derived stats and starting standings this draft would make, with the
 * problems that block the current step. Confirm creates the run through the
 * store and walks into the Bamboo Dormitories.
 */
import { gameContent, gameStore, useAppStore } from '../store.ts';
import { AttributeStep, TraitStep } from './BuildSteps.tsx';
import styles from './Creation.module.css';
import { CREATION_STEPS, STEP_LABEL, useCreationStore, type CreationStep } from './creationStore.ts';
import { ConfirmStep, EchoStep, NameStep } from './FinalSteps.tsx';
import { OriginStep, RootStep } from './OriginRootSteps.tsx';
import { previewOf, stepOf } from './preview.ts';
import { PreviewPanel } from './PreviewPanel.tsx';

const HEADLINE: Readonly<Record<CreationStep, string>> = {
  origin: 'Who were you before the gate?',
  root: 'What does Heaven say you are?',
  attributes: 'What did the years make of you?',
  traits: 'What do you carry, and what carries you?',
  echoes: 'What remembers you from before?',
  name: 'What will the ledger call you?',
  confirm: 'Thirty days. Three seats.',
};

export function CreationFlow() {
  const { step, draft, meta, go } = useCreationStore();
  const setScene = useAppStore((s) => s.setScene);
  const preview = previewOf(draft, meta, gameContent);
  const index = CREATION_STEPS.indexOf(step);
  const here = preview.problems.filter((p) => stepOf(p) === step && step !== 'confirm');
  const begin = () => {
    const made = gameStore.getState().newRun({ ...draft, name: draft.name.trim() }, meta);
    if (!made.ok) return;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setScene('diorama');
  };

  return (
    <div className={styles.root} data-testid="creation" data-step={step}>
      <nav className={styles.rail} aria-label="Creation steps">
        {CREATION_STEPS.map((s, i) => {
          const flagged = s !== 'confirm' && preview.problems.some((p) => stepOf(p) === s);
          return (
            <button
              key={s}
              type="button"
              className={`${styles.railStep} ${s === step ? styles.current : ''} ${flagged && i < index ? styles.flagged : ''}`}
              onClick={() => go(s)}
              aria-current={s === step ? 'step' : undefined}
              data-testid={`creation-step-${s}`}
            >
              <span className={styles.railNum}>{i + 1}</span>
              {STEP_LABEL[s]}
            </button>
          );
        })}
      </nav>
      <div className={styles.body}>
        <section className={styles.main}>
          <h2 className={styles.headline}>{HEADLINE[step]}</h2>
          {step === 'origin' && <OriginStep />}
          {step === 'root' && <RootStep />}
          {step === 'attributes' && <AttributeStep />}
          {step === 'traits' && <TraitStep />}
          {step === 'echoes' && <EchoStep />}
          {step === 'name' && <NameStep />}
          {step === 'confirm' && <ConfirmStep preview={preview} begin={begin} />}
          {here.length > 0 && (
            <ul className={styles.problems} data-testid="step-problems">
              {here.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </section>
        <PreviewPanel preview={preview} />
      </div>
      <footer className={styles.nav}>
        <button type="button" className={styles.ghost} onClick={() => (index === 0 ? setScene('title') : go(CREATION_STEPS[index - 1]!))} data-testid="creation-back">
          {index === 0 ? 'Back to the title' : 'Back'}
        </button>
        {step !== 'confirm' && (
          <button type="button" className={styles.next} onClick={() => go(CREATION_STEPS[index + 1]!)} data-testid="creation-next">
            {STEP_LABEL[CREATION_STEPS[index + 1]!]} →
          </button>
        )}
      </footer>
    </div>
  );
}
