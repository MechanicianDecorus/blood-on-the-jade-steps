/**
 * @module ui/RunPanel
 * The M1 run HUD (docs/08 M1): a dev quick-start, the perceived run at a
 * glance, and one button per M1 activity. It reads only the perceived view
 * (ui/bridge/selectors.ts) and writes only through `dispatch`. M2 replaces the
 * buttons with diegetic interactions; M6 adds the creation screens.
 */
import type { DomainEvent, GameCommand } from '../core/schema/index.ts';
import { describeSlot } from '../core/calendar/time.ts';
import styles from './App.module.css';
import { usePerceivedRun } from './bridge/selectors.ts';
import { devCreation } from './devRun.ts';
import { gameContent, gameStore, useAppStore, useGameStore } from './store.ts';

const ACT = {
  rest: { type: 'commit_activity', params: { activity: 'rest' } },
  train: { type: 'commit_activity', params: { activity: 'cultivate', minigame: 'qi_gathering', tier: 1, purpose: 'train' } },
  breakthrough: {
    type: 'commit_activity',
    params: { activity: 'cultivate', minigame: 'meridian_circulation', tier: 1, purpose: 'breakthrough' },
  },
  pressOn: { type: 'expedition_choice', option: 0 },
  turnBack: { type: 'expedition_choice', option: 1 },
  abandon: { type: 'abandon_run' },
} as const satisfies Record<string, GameCommand>;

const firstChore = gameContent.chores.all[0];
const firstExpedition = gameContent.expeditions.all[0];

function describe(e: DomainEvent): string | null {
  switch (e.type) {
    case 'denied':
      return `Denied: ${e.reason}`;
    case 'minigame_resolved':
      return `${e.minigame.replace('_', ' ')}: grade ${e.grade}${e.catastrophic ? ' (backlash!)' : ''}`;
    case 'breakthrough':
      return `Breakthrough: Layer ${e.layer}`;
    case 'bottleneck':
      return `Bottleneck at Layer ${e.layer}`;
    case 'battle_ended':
      return `Battle: ${e.outcome}`;
    case 'setback':
      return `Setback: ${e.setback.replace('_', ' ')} +${e.amount}`;
    case 'rumor':
      return e.text;
    case 'run_ended':
      return `The month ends: ${e.kind.replace('_', ' ')}`;
    default:
      return null;
  }
}

export function RunPanel() {
  const view = usePerceivedRun();
  const events = useGameStore((s) => s.events);
  const seed = useAppStore((s) => s.seed);
  const dispatch = (cmd: GameCommand) => () => void gameStore.getState().dispatch(cmd);
  const begin = () => void gameStore.getState().newRun(devCreation(seed));

  if (!view) {
    return (
      <section className={styles.run} data-testid="run-panel">
        <button type="button" className={styles.button} onClick={begin}>
          Begin a run
        </button>
      </section>
    );
  }

  const { calendar, character: ch, merit, pending, ended } = view;
  const c = ch.cultivation;
  const a = ch.afflictions;
  const ailments = [
    a.injury && `injury ${a.injury}`,
    a.qiDeviation && `qi deviation ${a.qiDeviation}`,
    a.toxicity && `toxicity ${a.toxicity}`,
    a.foundationPurity < 100 && `purity ${a.foundationPurity}`,
    a.heartDemon && `heart demon ${a.heartDemon}`,
  ].filter(Boolean);
  const log = events
    .map((s) => describe(s.event))
    .filter((t): t is string => t !== null)
    .slice(-3);
  const daytime = calendar.timeSlot === 'morning' || calendar.timeSlot === 'afternoon';

  return (
    <section className={styles.run} data-testid="run-panel">
      <div className={styles.row}>
        <strong data-testid="run-slot">{describeSlot(calendar.slot)}</strong>
        <span>{calendar.weather}</span>
      </div>
      <div data-testid="run-layer">
        Qi Condensation {c.layer} · {c.progress}/{c.progressToNext}
        {c.atBottleneck ? ' · bottleneck' : ''}
      </div>
      <div className={styles.row}>
        <span data-testid="run-merit">Merit {merit.net}</span>
        <span>Stones {view.inventory.spiritStones}</span>
      </div>
      <div className={styles.row}>
        <span data-testid="run-hp">
          HP {ch.hp}/{ch.stats.max_hp}
        </span>
        <span>
          Qi {ch.qi}/{ch.stats.max_qi}
        </span>
      </div>
      {ailments.length > 0 && <div className={styles.muted}>{ailments.join(' · ')}</div>}

      {ended ? (
        <div className={styles.ended} data-testid="run-ended">
          {ended.kind.replace('_', ' ')}: {ended.cause}
          <button type="button" className={styles.button} onClick={() => useAppStore.getState().setScene('wheel')} data-testid="run-wheel">
            Turn the Wheel
          </button>
          <button type="button" className={styles.ghost} onClick={begin}>
            Begin again (quick start)
          </button>
        </div>
      ) : pending?.kind === 'minigame' ? (
        <div className={styles.actions} data-testid="run-pending">
          <span>In session ({pending.minigame.replace('_', ' ')}, tier {pending.tier})…</span>
        </div>
      ) : pending?.kind === 'expedition' ? (
        <div className={styles.actions} data-testid="run-pending">
          <span>
            Expedition: step {pending.step + 1} of {pending.steps}
          </span>
          <button type="button" className={styles.button} onClick={dispatch(ACT.pressOn)}>
            Press on
          </button>
          <button type="button" className={styles.button} onClick={dispatch(ACT.turnBack)}>
            Turn back
          </button>
        </div>
      ) : (
        <div className={styles.actions}>
          <button type="button" className={styles.button} onClick={dispatch(ACT.rest)}>
            Rest
          </button>
          {c.atBottleneck ? (
            <button type="button" className={styles.button} onClick={dispatch(ACT.breakthrough)}>
              Break through
            </button>
          ) : (
            <button type="button" className={styles.button} onClick={dispatch(ACT.train)}>
              Cultivate
            </button>
          )}
          {firstChore && daytime && (
            <button
              type="button"
              className={styles.button}
              onClick={dispatch({ type: 'commit_activity', params: { activity: 'sect_chore', chore: firstChore.id } })}
            >
              Chore
            </button>
          )}
          {firstExpedition && (
            <button
              type="button"
              className={styles.button}
              onClick={dispatch({ type: 'commit_activity', params: { activity: 'expedition', expedition: firstExpedition.id } })}
            >
              Expedition
            </button>
          )}
          <button type="button" className={styles.button} onClick={dispatch(ACT.abandon)}>
            Abandon
          </button>
        </div>
      )}
      {log.length > 0 && (
        <ul className={styles.log} data-testid="run-log">
          {log.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
