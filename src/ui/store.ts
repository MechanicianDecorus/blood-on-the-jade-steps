/**
 * @module ui/store
 * The Zustand State Bridge (docs/01 §4). Two stores:
 *
 *  - `useAppStore`: shell state (URL seed, M0 preview slot, scene readiness, and
 *    from M2 the current scene, the examine toast and the URL weather override;
 *    from M3 the dev battle-camera hold).
 *  - `gameStore` / `useGameStore`: the run. `dispatch(cmd)` → core `reduce` →
 *    append events to a 256-entry ring buffer with a monotonic `eventSeq`
 *    (and keep the last dispatch's events alone, one battle batch) →
 *    autosave on `slot_advanced`, entering or leaving a battle (docs/01 §5).
 *    Every dispatched command, denials included, is logged for the repro capsule.
 *
 * The Wheel (M7, docs/06 §8.5): the store also holds the Samsara profile
 * (`meta`, loaded from storage). When a dispatch ends the run, `concludeRun`
 * merges the life into a new profile, which is saved FIRST; only once it is
 * safely written are the run save and its capsule deleted. If the meta write
 * fails, the ended run is saved instead and the next `resume()` concludes it
 * (concludeRun is idempotent by runId). The ended run stays in memory for its
 * end screens; `lastLife` is what the Wheel shows first.
 *
 * `devPatch` applies a `core/run/devTools` patch (teleport, set slot). Patches
 * bypass the reducer, so the repro capsule is dropped (in memory and storage).
 *
 * `createGameStore(deps)` is the testable factory (Node tests pass an in-memory
 * KeyValueStore). `minigameDriver` (bridge/minigame.ts, M4) follows the run's
 * pending minigame and plays it. The raw run lives here; components read it only through
 * `ui/bridge/selectors.ts` (the Perception Firewall).
 */
import { create, useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { STORAGE_KEYS, TOTAL_SLOTS } from '../core/constants.ts';
import { createMeta } from '../core/meta/profile.ts';
import { createRun, type CreateRunResult } from '../core/run/createRun.ts';
import { reduce } from '../core/run/reduce.ts';
import { concludeRun } from '../core/samsara/conclude.ts';
import type { DevPatch } from '../core/run/devTools.ts';
import { REPLAY_PROFILE, type ReplayCapsule } from '../core/run/replay.ts';
import type {
  ContentDB,
  CreationChoices,
  DomainEvent,
  EchoId,
  GameCommand,
  ReincarnationMetaState,
  RunSaveState,
  RunSummary,
  Weather,
} from '../core/schema/index.ts';
import { buildContentDB } from '../data/index.ts';
import { createMinigameDriver, type MinigameDriverState } from './bridge/minigame.ts';
import {
  browserStore,
  clearRun,
  loadMeta,
  loadRun,
  memoryStore,
  saveMeta,
  saveRun,
  type KeyValueStore,
  type SaveResult,
} from './bridge/storage.ts';
import { readSceneParams, type BattleShot, type SceneKind } from './sceneParams.ts';

// ── Shell ────────────────────────────────────────────────────────────────────
export interface Toast {
  /** Monotonic, so the same text twice still re-shows. */
  readonly id: number;
  readonly title: string;
  readonly text: string;
  /** The ⧗ seal: using this costs a slot. */
  readonly seal: boolean;
}

export interface AppState {
  readonly seed: string;
  readonly previewSlot: number;
  readonly sceneReady: boolean;
  readonly scene: SceneKind;
  readonly toast: Toast | null;
  /** `?weather=`: what the diorama shows, never what the sim rolled. */
  readonly weatherOverride: Weather | null;
  /** Master mute (`?mute=1` and `?freeze=1` start muted). */
  readonly muted: boolean;
  /** Dev `?shot=`: hold the battle camera on one shot (screenshots). */
  readonly battleShot: BattleShot | null;
  /** Dev `?arena=`: stage battles on another arena (presentation only, M7 screenshots). */
  readonly arenaOverride: string | null;
  setSeed(seed: string): void;
  advancePreviewSlot(): void;
  markSceneReady(): void;
  setScene(scene: SceneKind): void;
  showToast(title: string, text: string, seal?: boolean): void;
  clearToast(): void;
  setMuted(muted: boolean): void;
  setBattleShot(shot: BattleShot | null): void;
}

function initialSeed(): string {
  if (typeof window === 'undefined') return 'jade-0001';
  return new URLSearchParams(window.location.search).get('seed') ?? 'jade-0001';
}

function initialParams() {
  return typeof window === 'undefined' ? null : readSceneParams(window.location.search);
}

export const useAppStore = create<AppState>()((set) => ({
  seed: initialSeed(),
  previewSlot: 0,
  sceneReady: false,
  scene: 'title',
  toast: null,
  weatherOverride: initialParams()?.weather ?? null,
  muted: initialParams()?.mute ?? false,
  battleShot: initialParams()?.shot ?? null,
  arenaOverride: initialParams()?.arena ?? null,
  setSeed: (seed) => set({ seed }),
  advancePreviewSlot: () => set((s) => ({ previewSlot: (s.previewSlot + 1) % TOTAL_SLOTS })),
  markSceneReady: () => set({ sceneReady: true }),
  setScene: (scene) => set({ scene }),
  showToast: (title, text, seal = false) => set((s) => ({ toast: { id: (s.toast?.id ?? 0) + 1, title, text, seal } })),
  clearToast: () => set({ toast: null }),
  setMuted: (muted) => set({ muted }),
  setBattleShot: (battleShot) => set({ battleShot }),
}));

// ── Run bridge ───────────────────────────────────────────────────────────────
export const EVENT_BUFFER_CAP = 256;
/** The repro log beside the run save (docs/01 §4.3 capsule). */
export const CAPSULE_KEY = `${STORAGE_KEYS.run}.capsule`;

export interface StampedEvent {
  readonly seq: number;
  readonly event: DomainEvent;
}

/** The life the Wheel last turned on: its epitaph and what it earned. */
export interface LastLife {
  readonly summary: RunSummary;
  readonly earned: readonly EchoId[];
  /** Echoes the profile did not hold before this life. */
  readonly fresh: readonly EchoId[];
}

export interface GameState {
  readonly run: RunSaveState | null;
  /** The Samsara profile (docs/06 §8): read by creation, written only through concludeRun. */
  readonly meta: ReincarnationMetaState;
  readonly lastLife: LastLife | null;
  readonly metaSave: SaveResult | null;
  /** Null when the run was loaded without its command log. */
  readonly capsule: ReplayCapsule | null;
  /** The newest EVENT_BUFFER_CAP events; `seq` is monotonic for the store's life. */
  readonly events: readonly StampedEvent[];
  readonly eventSeq: number;
  /** The events of the last dispatch alone (one battle batch, for choreography). */
  readonly lastEvents: readonly DomainEvent[];
  readonly lastSave: SaveResult | null;
  /** Create a run against `meta` (default: the store's profile). */
  newRun(choices: CreationChoices, meta?: ReincarnationMetaState): CreateRunResult;
  /** Resume the autosave, if any (an ended save is concluded on the Wheel). Returns the load status. */
  resume(): 'empty' | 'loaded' | 'refused';
  dispatch(cmd: GameCommand): readonly DomainEvent[];
  /** Dev only: applies a devTools patch and drops the capsule (no longer a faithful replay). */
  devPatch(patch: (run: RunSaveState) => DevPatch): DevPatch;
}

export interface GameStoreDeps {
  readonly content: ContentDB;
  readonly storage: KeyValueStore;
}

const AUTOSAVE_ON: ReadonlySet<DomainEvent['type']> = new Set(['slot_advanced', 'battle_started', 'battle_ended']);

function stamp(events: readonly StampedEvent[], seq: number, fresh: readonly DomainEvent[]): StampedEvent[] {
  const next = [...events, ...fresh.map((event, i) => ({ seq: seq + i + 1, event }))];
  return next.length > EVENT_BUFFER_CAP ? next.slice(next.length - EVENT_BUFFER_CAP) : next;
}

function readCapsule(storage: KeyValueStore, run: RunSaveState): ReplayCapsule | null {
  try {
    const text = storage.getItem(CAPSULE_KEY);
    const c = text === null ? null : (JSON.parse(text) as ReplayCapsule);
    return c && c.seed === run.seed && Array.isArray(c.commands) ? c : null;
  } catch {
    return null;
  }
}

/** The profile in storage, or a fresh one (a refused save was moved to `.bak` by the loader). */
function initialMeta(storage: KeyValueStore): ReincarnationMetaState {
  const loaded = loadMeta(storage);
  return loaded.status === 'loaded' ? loaded.value : createMeta(REPLAY_PROFILE);
}

export function createGameStore({ content, storage }: GameStoreDeps): StoreApi<GameState> {
  const autosave = (run: RunSaveState, capsule: ReplayCapsule | null): SaveResult => {
    const result = saveRun(storage, run);
    if (result.ok && capsule) {
      try {
        storage.setItem(CAPSULE_KEY, JSON.stringify(capsule));
      } catch {
        // The capsule is a debugging aid; a full quota must not break the save.
      }
    }
    return result;
  };

  const dropCapsule = () => {
    try {
      storage.removeItem(CAPSULE_KEY);
    } catch {
      // Best effort: a stale capsule is refused on resume anyway (seed + command check).
    }
  };

  return createStore<GameState>()((set, get) => {
    /** The life is over: turn the Wheel, save the profile, then (only then) delete the run save. */
    const conclude = (run: RunSaveState, capsule: ReplayCapsule | null): Partial<GameState> => {
      const c = concludeRun(run, get().meta, content);
      if (!c.ok) return {};
      const metaSave = c.repeat ? { ok: true as const, bytes: 0 } : saveMeta(storage, c.meta);
      if (metaSave.ok) {
        clearRun(storage);
        dropCapsule();
      } else autosave(run, capsule);
      return {
        meta: c.meta,
        metaSave,
        lastLife: { summary: c.summary, earned: c.earned, fresh: c.fresh },
      };
    };

    return {
      run: null,
      meta: initialMeta(storage),
      lastLife: null,
      metaSave: null,
      capsule: null,
      events: [],
      eventSeq: 0,
      lastEvents: [],
      lastSave: null,

      newRun(choices, meta = get().meta) {
        const result = createRun(choices, meta, content);
        if (!result.ok) return result;
        // A fresh profile replays without itself; a turned Wheel travels with the capsule.
        const capsule: ReplayCapsule =
          meta.totalRuns > 0
            ? { seed: choices.seed, creation: choices, commands: [], meta }
            : { seed: choices.seed, creation: choices, commands: [] };
        set({
          run: result.run,
          capsule,
          lastEvents: [],
          lastSave: autosave(result.run, capsule),
        });
        return result;
      },

      resume() {
        const loaded = loadRun(storage);
        if (loaded.status !== 'loaded') return loaded.status;
        const capsule = readCapsule(storage, loaded.value);
        // A life that ended without reaching the Wheel (a failed meta write) is concluded now.
        const turned = loaded.value.ended ? conclude(loaded.value, capsule) : {};
        set({ run: loaded.value, capsule, lastEvents: [], ...turned });
        return 'loaded';
      },

      dispatch(cmd) {
        const { run, capsule, events, eventSeq } = get();
        if (!run) {
          const denied: DomainEvent = {
            type: 'denied',
            reason: 'no run in progress',
          };
          set({
            events: stamp(events, eventSeq, [denied]),
            eventSeq: eventSeq + 1,
            lastEvents: [denied],
          });
          return [denied];
        }
        const result = reduce(run, cmd, content);
        const nextCapsule = capsule ? { ...capsule, commands: [...capsule.commands, cmd] } : null;
        const ended = result.events.some((e) => e.type === 'run_ended');
        const save =
          !ended && result.events.some((e) => AUTOSAVE_ON.has(e.type))
            ? autosave(result.run, nextCapsule)
            : get().lastSave;
        const turned = ended ? conclude(result.run, nextCapsule) : {};
        set({
          ...turned,
          run: result.run,
          capsule: nextCapsule,
          events: stamp(events, eventSeq, result.events),
          eventSeq: eventSeq + result.events.length,
          lastEvents: result.events,
          lastSave: save,
        });
        return result.events;
      },

      devPatch(patch) {
        const { run } = get();
        if (!run) return { ok: false, reason: 'no run in progress' };
        const result = patch(run);
        if (!result.ok) return result;
        dropCapsule();
        set({ run: result.run, capsule: null, lastEvents: [] });
        return result;
      },
    };
  });
}

export const gameContent: ContentDB = buildContentDB();
export const gameStore: StoreApi<GameState> = createGameStore({
  content: gameContent,
  storage: browserStore() ?? memoryStore(),
});

export function useGameStore<T>(selector: (s: GameState) => T): T {
  return useStore(gameStore, selector);
}

/** The live minigame session (bridge/minigame.ts), kept in step with `run.pending`. */
export const minigameDriver: StoreApi<MinigameDriverState> = createMinigameDriver(gameStore, gameContent);
gameStore.subscribe(() => minigameDriver.getState().sync());
minigameDriver.getState().sync();

export function useMinigameDriver<T>(selector: (s: MinigameDriverState) => T): T {
  return useStore(minigameDriver, selector);
}
