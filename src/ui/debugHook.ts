/**
 * @module ui/debugHook
 * `window.__BOJS__`: the scripted-inspection surface Playwright (and Claude
 * Code via headless Chromium) uses to read state and drive the game without
 * scraping pixels (docs/01 §4.3).
 *
 *   M0  coreApiVersion · ready() · seed() · previewSlot()
 *   M1  state()     perceived snapshot (Perception Firewall: no flaws, no forged
 *                   merit flags, no RNG) or null before a run exists
 *       dispatch()  GameCommand → the DomainEvents it produced
 *       capsule()   { seed, creation, commands } repro capsule, or null
 *       events()    the stamped event ring buffer; eventSeq() its cursor
 *       dev only:   newRun(overrides?) quick-start · rawRun() the raw save
 *   M2  renderInfo()  { calls, triangles, frames } of the last rendered frame
 *       scene()       'title' | 'diorama' (since M6 also 'creation')
 *       audio()       { state, muted, voices, sampleRate } of the Web Audio engine
 *       projectTile(x, y)  page pixel of a tile's walking surface in the current
 *                     zone (for pixel probes such as the shadow check)
 *       dev only:   teleport(zone, x?, y?) · setSlot(i): devTools patches that
 *                   bypass the reducer and drop the repro capsule
 *   M3  battle()      the perceived battle (shown telegraphs only) or null
 *       fighters()    each fighter's sprite quad in page pixels (for probes)
 *       dev only:   startBattle(enc) opens an encounter on the spot (a devTools
 *                   patch) · battleShot(shot | null) holds the battle camera ·
 *                   hideFighters(ids) takes fighters off the stage for a diff
 *   M4  minigame()    the open session: perceived view, input log, endTick, the
 *                     session hash (risk R3: equals core's replay of the log) and,
 *                     once resolved, the outcome; null when none is open
 *       dev only:   startMinigame(kind, tier?) opens one on the spot ·
 *                   minigameAdvance(ticks) steps a timing game (frozen pages
 *                   do not run the fixed-step loop) · minigameInput(input)
 *                   presses/releases a key (stamped at the next tick) or makes
 *                   a puzzle move
 *   M5  sect()        the living sect as the UI shows it: the folk in this zone
 *                     (name, tile, doing, eavesdrop), the shimmering subjects and
 *                     the open panel (npc card, trade, activity picker, ledger;
 *                     since M6 the journal)
 *   M6  creation()    the creation screens: the step shown, the draft and the
 *                     validation problems; null outside them
 *   M7  meta()        the reincarnation profile (lives, echoes, unlocks, karma,
 *                     history); scene() may be 'wheel'
 *       lastLife()    the life the store last concluded: its summary, the echoes
 *                     it earned and which were new; null before one ends
 *       dev only:   grantClues(ids) · setWeather(day, weather): devTools patches
 *                   for the Drowned Moon checks
 *   M8  audio()       still the engine status; now also audio.nodes() (live Web
 *                     Audio nodes: > 0 once the graph is built, muted or not)
 *                     and audio.graph() (volumes, mute, toxicity low-pass,
 *                     tinnitus, and the score: scene, tension, mode, bpm, phrases)
 *       settings()    the persisted settings (quality, volumes, mute, shake,
 *                     noFlashes, reducedMotion), whether the modal is open and
 *                     the engine's live feel scales (hit-stop, shake, flash…)
 *       dev only:   setAfflictions({ qiDeviation, heartDemon, toxicity, injury })
 *                   for the affliction soundscape and setback-overlay checks ·
 *                   flourish() plays the Breakthrough Flourish (screen only)
 */
import { CORE_API_VERSION } from '../core/index.ts';
import type { AudioGraph, AudioStatus } from '../audio/engine.ts';
import type { CreateRunResult } from '../core/run/createRun.ts';
import { sessionClock, sessionDone, sessionHash } from '../core/minigames/session.ts';
import {
  devGrantClues,
  devSetAfflictions,
  devSetSlot,
  devSetWeather,
  devStartBattle,
  devStartMinigame,
  devTeleport,
  type DevAfflictions,
  type DevMinigame,
  type DevPatch,
} from '../core/run/devTools.ts';
import type { ReplayCapsule } from '../core/run/replay.ts';
import type { PerceivedRun } from '../core/scrutiny/perceive.ts';
import type { PerceivedBattle } from '../core/scrutiny/perceiveBattle.ts';
import type { PerceivedSession } from '../core/scrutiny/perceiveMinigame.ts';
import type {
  CombatantId,
  CreationChoices,
  DomainEvent,
  EncounterId,
  GameCommand,
  Grade,
  MinigameInput,
  MinigameKey,
  MinigameKind,
  ReincarnationMetaState,
  RunSaveState,
  Weather,
  ZoneId,
} from '../core/schema/index.ts';
import { standPoint } from '../engine/diorama/plan.ts';
import { requestFlourish } from '../engine/feel/stageFx.ts';
import { fighterBoxes, hideFighters, type FighterBox } from '../engine/battle/probe.ts';
import { projectWorld, renderInfo, type RenderInfo } from '../engine/renderInfo.tsx';
import { audioEngine, audioGraph, audioStatus, type ScoreDiagnostics } from './audio.ts';
import { selectPerceived, selectPerceivedSession } from './bridge/selectors.ts';
import { useCreationStore, type CreationStep } from './creation/creationStore.ts';
import { previewOf } from './creation/preview.ts';
import { devCreation } from './devRun.ts';
import type { BattleShot, SceneKind } from './sceneParams.ts';
import { folkSpecs, shimmerSubjects } from './bridge/world.ts';
import { usePanelStore, type SectPanel } from './sect/panelStore.ts';
import { currentFeelScales, type FeelScales } from '../engine/settings.ts';
import type { SettingsState } from './settings/settingsState.ts';
import { useSettingsStore } from './settings/settingsStore.ts';
import { gameContent, gameStore, minigameDriver, useAppStore, type LastLife, type StampedEvent } from './store.ts';

export interface MinigameProbe {
  readonly kind: MinigameKind | 'inheritance_trial';
  readonly family: 'timing' | 'puzzle';
  readonly tier: number;
  readonly clock: number;
  readonly done: boolean;
  /** `sessionHash` of the session as the UI stepped it. */
  readonly hash: string;
  readonly inputs: readonly MinigameInput[];
  /** The endTick the resolution was dispatched with (0 until then, and for puzzles). */
  readonly endTick: number;
  readonly view: PerceivedSession | null;
  readonly outcome: { readonly grade: Grade; readonly score: number; readonly catastrophic: boolean; readonly auto: boolean; readonly summary: readonly string[] } | null;
}

function minigameProbe(): MinigameProbe | null {
  const d = minigameDriver.getState();
  if (!d.session) return null;
  const o = d.outcome;
  return {
    kind: d.session.kind,
    family: d.session.family,
    tier: d.session.tier,
    clock: sessionClock(d.session),
    done: sessionDone(d.session),
    hash: sessionHash(d.session),
    inputs: d.log,
    endTick: d.endTick,
    view: selectPerceivedSession(d.session, gameStore.getState().run),
    outcome: o ? { grade: o.grade, score: o.score, catastrophic: o.catastrophic, auto: o.auto, summary: o.summary } : null,
  };
}

/** `__BOJS__.audio`: callable for the status (M2), with the M8 graph probes on it. */
export interface AudioProbe {
  (): AudioStatus;
  nodes(): number;
  graph(): AudioGraph & { readonly score: ScoreDiagnostics };
}

export interface BojsDebugHook {
  readonly coreApiVersion: string;
  /** True once the R3F canvas has been created. */
  ready(): boolean;
  seed(): string;
  previewSlot(): number;
  state(): PerceivedRun | null;
  dispatch(cmd: GameCommand): readonly DomainEvent[];
  capsule(): ReplayCapsule | null;
  events(): readonly StampedEvent[];
  eventSeq(): number;
  renderInfo(): RenderInfo;
  scene(): SceneKind;
  readonly audio: AudioProbe;
  /** The persisted settings and whether the settings modal is open (M8). */
  settings(): SettingsState & { readonly open: boolean; readonly feel: FeelScales };
  /** Dev builds only: set the disciple's afflictions outright (M8). */
  setAfflictions?(afflictions: DevAfflictions): DevPatch;
  /** Dev builds only: play the Breakthrough Flourish on screen (no sim change). */
  flourish?(): void;
  /** `dx`, `dz` (0–1) pick a point within the tile; the centre by default. */
  projectTile(x: number, y: number, dx?: number, dz?: number): { x: number; y: number } | null;
  /** Dev builds only. */
  newRun?(overrides?: Partial<CreationChoices>): CreateRunResult;
  /** Dev builds only: hidden truth included. Never use it to drive gameplay. */
  rawRun?(): RunSaveState | null;
  /** Dev builds only: move to a zone (its spawn unless x and y are given). */
  teleport?(zone: ZoneId, x?: number, y?: number): DevPatch;
  /** Dev builds only: jump the calendar to slot i (0 = Day 1 Dawn). */
  setSlot?(slot: number): DevPatch;
  /** The battle through the Perception Firewall, or null outside one. */
  battle(): PerceivedBattle | null;
  /** Dev builds only: open an encounter now. */
  startBattle?(encounter: EncounterId): DevPatch;
  /** Each battle fighter's sprite quad in page pixels (empty outside a battle). */
  fighters(): readonly FighterBox[];
  /** Dev builds only: hold the battle camera on a shot (null: let it choose). */
  battleShot?(shot: BattleShot | null): void;
  /** Dev builds only: take these fighters off the stage (an empty list restores them). */
  hideFighters?(ids: readonly string[]): void;
  /** The open minigame session, or null. */
  minigame(): MinigameProbe | null;
  /** Dev builds only: open a minigame session now. */
  startMinigame?(kind: DevMinigame, tier?: number): DevPatch;
  /** Dev builds only: step the open timing game `ticks` times; returns its clock. */
  minigameAdvance?(ticks: number): number;
  /** Dev builds only: a key change (timing; `tick` is ignored, the next tick stamps it) or a puzzle move. */
  minigameInput?(input: MinigameInput | { kind: 'press' | 'release'; key: string }): void;
  /** The living sect as shown: folk, shimmer subjects and the open panel (perceived only). */
  sect(): SectProbe;
  /** The creation screens: step, draft and validation problems (null outside them). */
  creation(): CreationProbe | null;
  /** The reincarnation profile (M7). */
  meta(): ReincarnationMetaState;
  /** The life last concluded, or null. */
  lastLife(): LastLife | null;
  /** Dev builds only: learn these clues outright. */
  grantClues?(clues: readonly string[]): DevPatch;
  /** Dev builds only: rewrite one day's weather (1-based). */
  setWeather?(day: number, weather: Weather): DevPatch;
}

export interface CreationProbe {
  readonly step: CreationStep;
  readonly draft: CreationChoices;
  readonly problems: readonly string[];
}

function creationProbe(): CreationProbe | null {
  if (useAppStore.getState().scene !== 'creation') return null;
  const { step, draft, meta } = useCreationStore.getState();
  return { step, draft, problems: previewOf(draft, meta, gameContent).problems };
}

export interface SectProbe {
  readonly folk: readonly { readonly id: string; readonly name: string; readonly x: number; readonly y: number; readonly doing: string; readonly eavesdrop: boolean }[];
  readonly shimmer: readonly string[];
  readonly panel: SectPanel | null;
}

function sectProbe(): SectProbe {
  const view = selectPerceived(gameStore.getState().run);
  return {
    folk: folkSpecs(view).map((f) => ({ id: f.id, name: f.name, x: f.tile.x, y: f.tile.y, doing: f.doing, eavesdrop: f.eavesdrop })),
    shimmer: shimmerSubjects(view),
    panel: usePanelStore.getState().panel,
  };
}

declare global {
  interface Window {
    __BOJS__?: BojsDebugHook;
  }
}

export function installDebugHook(dev: boolean = import.meta.env.DEV): void {
  const hook: BojsDebugHook = {
    coreApiVersion: CORE_API_VERSION,
    ready: () => useAppStore.getState().sceneReady,
    seed: () => useAppStore.getState().seed,
    previewSlot: () => useAppStore.getState().previewSlot,
    state: () => selectPerceived(gameStore.getState().run),
    dispatch: (cmd) => gameStore.getState().dispatch(cmd),
    capsule: () => gameStore.getState().capsule,
    events: () => gameStore.getState().events,
    eventSeq: () => gameStore.getState().eventSeq,
    renderInfo,
    scene: () => useAppStore.getState().scene,
    audio: Object.assign(() => audioStatus(), { nodes: () => audioEngine.nodes(), graph: audioGraph }),
    settings: () => ({ ...useSettingsStore.getState().settings, open: useSettingsStore.getState().open, feel: currentFeelScales() }),
    projectTile: (x, y, dx = 0.5, dz = 0.5) => {
      const run = gameStore.getState().run;
      const zone = gameContent.zones.find(selectPerceived(run)?.world.location.zone ?? 'zone.outer_courtyard');
      if (!zone) return null;
      const [, wy] = standPoint(zone, { x, y });
      return projectWorld(x + dx, wy, y + dz);
    },
    battle: () => selectPerceived(gameStore.getState().run)?.battle ?? null,
    fighters: fighterBoxes,
    minigame: minigameProbe,
    sect: sectProbe,
    creation: creationProbe,
    meta: () => gameStore.getState().meta,
    lastLife: () => gameStore.getState().lastLife,
  };
  if (dev) {
    hook.newRun = (overrides = {}) => gameStore.getState().newRun({ ...devCreation(useAppStore.getState().seed), ...overrides });
    hook.rawRun = () => gameStore.getState().run;
    hook.teleport = (zone, x, y) =>
      gameStore.getState().devPatch((run) => devTeleport(run, zone, x === undefined || y === undefined ? null : { x, y }, gameContent));
    hook.setSlot = (slot) => gameStore.getState().devPatch((run) => devSetSlot(run, slot, gameContent));
    hook.startBattle = (encounter) => gameStore.getState().devPatch((run) => devStartBattle(run, encounter, gameContent));
    hook.grantClues = (clues) => gameStore.getState().devPatch((run) => devGrantClues(run, clues, gameContent));
    hook.setWeather = (day, weather) => gameStore.getState().devPatch((run) => devSetWeather(run, day, weather));
    hook.setAfflictions = (afflictions) => gameStore.getState().devPatch((run) => devSetAfflictions(run, afflictions, gameContent));
    hook.flourish = requestFlourish;
    hook.battleShot = (shot) => useAppStore.getState().setBattleShot(shot);
    hook.hideFighters = (ids) => hideFighters(ids as readonly CombatantId[]);
    hook.startMinigame = (kind, tier = 1) => gameStore.getState().devPatch((run) => devStartMinigame(run, kind, tier, gameContent));
    hook.minigameAdvance = (ticks) => {
      for (let i = 0; i < ticks; i++) minigameDriver.getState().tick();
      const s = minigameDriver.getState().session;
      return s ? sessionClock(s) : 0;
    };
    hook.minigameInput = (input) => {
      const d = minigameDriver.getState();
      if (input.kind === 'press') d.press(input.key as MinigameKey);
      else if (input.kind === 'release') d.release(input.key as MinigameKey);
      else d.move(input as Exclude<MinigameInput, { kind: 'press' | 'release' }>);
    };
  }
  window.__BOJS__ = hook;
}
