/**
 * @module ui/bridge/minigame
 * The minigame half of the State Bridge (docs/01 §3.2, docs/04 §3, risk R3 of
 * docs/08). While the run has a playable minigame pending, the driver opens the
 * very session core will replay (`openSession` from `run.pending.seed`) and
 * steps it with the core sim:
 *
 *   timing   one `tick()` per fixed 1/60 s step (ui/minigames/useFixedStep.ts
 *            calls it; frozen pages and the debug hook call it by hand). Keys
 *            pressed or released between ticks are queued and stamped with the
 *            tick that consumes them, so the log is exactly what was simulated.
 *            A key's second change in one tick waits for the next tick (the
 *            sims read one press or release per key per tick).
 *   puzzle   each `move()` is one step and one log entry.
 *
 * When the session ends (or is abandoned) the driver dispatches
 * `resolve_minigame { inputs: log, endTick }`; the reducer replays the log from
 * the same seed, so the grade core applies is the one the player saw. The
 * session's own hash is kept for the R3 check (`__BOJS__.minigame()`).
 * `autoResolve()` takes the Practiced Routine instead.
 *
 * The session state holds hidden truth: UI code reads it only through
 * `selectPerceivedSession` (bridge/selectors.ts).
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import { openSession, sessionClock, sessionDone, sessionHash, stepSession, type MinigameSession } from '../../core/minigames/session.ts';
import type { ContentDB, DomainEvent, GameCommand, Grade, MinigameInput, MinigameKey, MinigameKind, RunSaveState } from '../../core/schema/index.ts';
import type { GameState } from '../store.ts';

type KeyChange = { readonly kind: 'press' | 'release'; readonly key: MinigameKey };
type Move = Exclude<MinigameInput, { kind: 'press' | 'release' }>;

export interface MinigameOutcome {
  readonly minigame: MinigameKind | 'inheritance_trial';
  readonly grade: Grade;
  readonly score: number;
  readonly catastrophic: boolean;
  readonly auto: boolean;
  readonly summary: readonly string[];
  /** Every event of the resolving dispatch (setbacks, cures, gains, the slot advance). */
  readonly events: readonly DomainEvent[];
}

export interface MinigameDriverState {
  /** Identity of the pending session being played (kind, tier, seed). */
  readonly key: string | null;
  readonly session: MinigameSession | null;
  readonly log: readonly MinigameInput[];
  /** Keys the player holds (key repeat is ignored). */
  readonly down: readonly MinigameKey[];
  readonly queued: readonly KeyChange[];
  /** `sessionHash` of the session as it ended in the UI (R3). */
  readonly hash: string | null;
  readonly endTick: number;
  readonly outcome: MinigameOutcome | null;
  /** A refused resolution (should not happen; shown rather than swallowed). */
  readonly error: string | null;
  /** A refused Practiced Routine, shown beside the session (which goes on). */
  readonly notice: string | null;
  /** Bumped on every change of the session, for subscribers that draw. */
  readonly frame: number;
  sync(): void;
  press(key: MinigameKey): void;
  release(key: MinigameKey): void;
  tick(): void;
  move(input: Move): void;
  abandon(): void;
  autoResolve(): void;
  dismiss(): void;
}

const pendingKey = (run: RunSaveState | null): string | null => {
  const p = run?.pending;
  if (!p || p.kind !== 'minigame' || p.minigame === 'inheritance_trial' || run?.ended) return null;
  return `${p.minigame}:${p.tier}:${p.seed.join('.')}`;
};

function outcomeOf(events: readonly DomainEvent[]): MinigameOutcome | null {
  const e = events.find((x): x is Extract<DomainEvent, { type: 'minigame_resolved' }> => x.type === 'minigame_resolved');
  return e ? { minigame: e.minigame, grade: e.grade, score: e.score, catastrophic: e.catastrophic, auto: e.auto, summary: e.summary, events } : null;
}

const IDLE = { key: null, session: null, log: [], down: [], queued: [], hash: null, endTick: 0, outcome: null, error: null, notice: null } as const;

export function createMinigameDriver(game: StoreApi<GameState>, content: ContentDB): StoreApi<MinigameDriverState> {
  return createStore<MinigameDriverState>()((set, get) => {
    const resolve = (session: MinigameSession, log: readonly MinigameInput[], endTick: number) => {
      const cmd: GameCommand = { type: 'resolve_minigame', inputs: log, endTick };
      const events = game.getState().dispatch(cmd);
      const outcome = outcomeOf(events);
      const denied = events.find((e) => e.type === 'denied');
      set((s) => ({
        session,
        log,
        endTick,
        hash: sessionHash(session),
        outcome,
        error: outcome ? null : denied?.type === 'denied' ? denied.reason : 'the session did not resolve',
        frame: s.frame + 1,
      }));
    };

    /** Ends a timing session that is done, or a puzzle that is. */
    const settle = (session: MinigameSession, log: readonly MinigameInput[]) => {
      if (!sessionDone(session)) return false;
      resolve(session, log, session.family === 'timing' ? sessionClock(session) : 0);
      return true;
    };

    return {
      ...IDLE,
      frame: 0,

      sync() {
        const s = get();
        if (s.outcome || s.error) return; // the result screen stays until dismissed
        const run = game.getState().run;
        const key = pendingKey(run);
        if (key === s.key) return;
        const opened = key && run ? openSession(run, content) : null;
        set({ ...IDLE, key: opened && typeof opened !== 'string' ? key : null, session: opened && typeof opened !== 'string' ? opened : null, frame: s.frame + 1 });
      },

      press(key) {
        const s = get();
        if (!s.session || s.outcome || s.session.family !== 'timing' || s.down.includes(key)) return;
        set({ down: [...s.down, key], queued: [...s.queued, { kind: 'press', key }] });
      },

      release(key) {
        const s = get();
        if (!s.session || s.outcome || !s.down.includes(key)) return;
        set({ down: s.down.filter((k) => k !== key), queued: [...s.queued, { kind: 'release', key }] });
      },

      tick() {
        const s = get();
        if (!s.session || s.outcome || s.session.family !== 'timing' || sessionDone(s.session)) return;
        const tick = sessionClock(s.session);
        const now: MinigameInput[] = [];
        const later: KeyChange[] = [];
        const seen = new Set<MinigameKey>();
        for (const q of s.queued) {
          if (seen.has(q.key)) later.push(q);
          else {
            seen.add(q.key);
            now.push({ kind: q.kind, key: q.key, tick });
          }
        }
        const session = stepSession(s.session, now);
        const log = now.length > 0 ? [...s.log, ...now] : s.log;
        set({ session, log, queued: later, frame: s.frame + 1 });
        settle(session, log);
      },

      move(input) {
        const s = get();
        if (!s.session || s.outcome || s.session.family !== 'puzzle' || sessionDone(s.session)) return;
        const session = stepSession(s.session, [input]);
        const log = [...s.log, input];
        set({ session, log, frame: s.frame + 1 });
        settle(session, log);
      },

      abandon() {
        const s = get();
        if (!s.session || s.outcome || sessionDone(s.session)) return;
        // Exactly what replaySession does with an unfinished log: abort where it stands.
        const endTick = s.session.family === 'timing' ? sessionClock(s.session) : 0;
        resolve(stepSession(s.session, [{ kind: 'abort' }]), s.log, endTick);
      },

      autoResolve() {
        const s = get();
        if (!s.session || s.outcome) return;
        const events = game.getState().dispatch({ type: 'auto_resolve_minigame' });
        const outcome = outcomeOf(events);
        const denied = events.find((e) => e.type === 'denied');
        if (outcome) set({ outcome, notice: null, frame: s.frame + 1 });
        else set({ notice: denied?.type === 'denied' ? denied.reason : 'the routine did not resolve', frame: s.frame + 1 });
      },

      dismiss() {
        set((s) => ({ ...IDLE, frame: s.frame + 1 }));
        get().sync();
      },
    };
  });
}
