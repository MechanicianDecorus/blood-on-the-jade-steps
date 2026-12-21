# 01 — Architecture & Stack

> Load this first in any session. It defines where code lives, what may import what, how state flows,
> how saves work, and how everything is verified headlessly.

## 1. Locked Stack

| Concern | Choice | Version (M0 lockfile) | Notes |
|---------|--------|-----------------------|-------|
| Language | TypeScript, `strict`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly` | 7.0.x | No enums/namespaces/parameter properties, so Node can run `.ts` tools directly. |
| Build/dev | Vite | 8.4.x | `npm run dev`, `npm run build`. |
| 3D | Three.js + @react-three/fiber | three 0.187 · R3F 9.8 | R3F owns the single `<Canvas>`; imperative Three in hooks where perf matters. |
| Post FX | pmndrs `postprocessing` via `@react-three/postprocessing` | 6.39 · 3.2 | Tilt-shift/DoF, bloom, tone mapping, vignette, grading, LUT. |
| UI | React 19 + CSS Modules | 19.3 | Overlays: HUD, dialogue, modals, loadouts, minigame canvases. |
| State bridge | Zustand | 5.1 | Holds `meta`, `run`, `view`, and the event queue. Never holds logic. |
| Unit/sim tests | Vitest (Node env) | 5.1 | Everything outside the browser. |
| Browser checks | Playwright (Chromium, SwiftShader WebGL) | 1.66 | Boot, scene and pixel-probe checks; screenshots only where needed. |
| Audio | Web Audio API, code-only synthesis | browser | No audio assets in MVP. Pure score logic tested in Vitest. |

Runtime dependencies are deliberately few (7). New dependencies need a line in this table and a reason.

## 2. Repository Layout & Layer Rules

```
blood-on-the-jade-steps/
├─ CLAUDE.md                 ← agent operating manual (commands, rules, where to look)
├─ docs/                     ← this design suite (mirrors of schema files are test-enforced)
├─ index.html · vite.config.ts · playwright.config.ts
├─ tsconfig.json             ← whole project (DOM + Node types)
├─ tsconfig.core.json        ← src/core + src/data with NO DOM lib, NO @types → headless by construction
├─ src/
│  ├─ main.tsx               ← app root (layer "app"): mounts React, installs debug hook
│  ├─ core/                  ← PURE deterministic simulation. Imports nothing outside core.
│  │  ├─ index.ts            ← public barrel
│  │  ├─ constants.ts        ← campaign numbers quoted by docs (M0)
│  │  ├─ assert.ts · wuxing.ts                                   (M0)
│  │  ├─ schema/             ← types-only contracts, mirrored in docs/07 (M0)
│  │  ├─ rng/                ← xoshiro128**, cyrb128/FNV hashes, named streams (M0)
│  │  ├─ calendar/           ← time.ts (M0) · weather.ts · advance.ts (M1)
│  │  ├─ content/            ← registry.ts (M0) · validate.ts (M1, run by tests/core/content)
│  │  ├─ rules/              ← modifiers.ts · conditions.ts · effects.ts (M1)
│  │  ├─ run/                ← createRun.ts · reduce.ts · pipeline.ts (M1)
│  │  ├─ persistence/        ← serialize.ts · validate.ts · migrate.ts (M1)
│  │  ├─ character/          ← derive.ts (stats) · creation.ts (M1/M6)
│  │  ├─ combat/             ← timeline · intents · resolve · ai (M3)
│  │  ├─ minigames/          ← one folder per kind + framework (M4)
│  │  ├─ setbacks/           ← apply · cure · combat rules (M4)
│  │  ├─ world/              ← zones (walkability) · schedules · merchants (M5)
│  │  ├─ rivals/             ← sim · sabotage · traces (M5)
│  │  ├─ scrutiny/           ← checks · perceive (Perception Firewall) (M5)
│  │  ├─ narrative/          ← dialogue · quests · assessment (M6)
│  │  ├─ qiyu/ · samsara/    ← (M7)
│  ├─ data/                  ← content registries; imports core only (M0: roots, stances, tiers, realms, samples)
│  ├─ engine/                ← Three/R3F presentation; imports core (read-only) + engine
│  │  ├─ assets/             ← presentation manifest schema + TAPA sprites, props, arenas, lighting
│  │  ├─ sprites/            ← pixelArt.ts (pure rasteriser, M0) · normals · Billboard
│  │  ├─ diorama/ · battle/ · postfx/ · feel/ · SceneDirector.tsx   (M2–M3)
│  │  ├─ postfx/lut.ts · FeelOverlay.ts · feel/flourish.ts · stageFx.ts (M8)
│  │  ├─ settings.ts         ← quality profiles and feel scales the UI pushes in (M8)
│  ├─ audio/                 ← Web Audio; imports core + audio
│  │  ├─ score/              ← pure theory/sequencing (M0 pentatonic.ts)
│  │  ├─ patches/ · engine.ts · director.ts                          (M2, M8)
│  │  ├─ voices.ts · scoreLoop.ts · layers.ts                        (M8)
│  └─ ui/                    ← React + Zustand bridge; may import everything
│     ├─ App.tsx · store.ts · debugHook.ts (M0)
│     ├─ bridge/ · hud/ · dialogue/ · combat/ · minigames/ · creation/ · meta/  (M1+)
│     └─ settings/ · audio.ts · feel.ts   ← settings modal and store; sound and feel bridges (M8)
├─ tests/                    ← Vitest (Node) unless under e2e/
│  ├─ core/ data/ engine/ audio/ architecture/ docs/   (M0)
│  ├─ sim/                   ← long-run bots, golden replays, repro capsules (M1+)
│  ├─ fixtures/              ← mini ContentDB, recorded command logs (M1+)
│  └─ e2e/                   ← Playwright specs
└─ tools/                    ← Node CLIs run via type stripping (`node tools/x.ts`)
   ├─ sync-doc-mirrors.ts (M0) · lib/
   └─ run-sim.ts · lib/bots.ts · lib/sim.ts (M1) · render-sprite.ts (M2) · balance.ts (M5)
```

### 2.1 Import rules (enforced by `tests/architecture/boundaries.test.ts`)

| Layer | May import (in-repo) | May import (packages) |
|-------|----------------------|-----------------------|
| `core` | core | — none — |
| `data` | core, data | — none — |
| `engine` | core, engine | three, @react-three/*, postprocessing, react |
| `audio` | core, audio | — none — (Web Audio is a browser global) |
| `ui` | core, data, engine, audio, ui | react, react-dom, zustand |
| `app` (`src/main.tsx`) | everything | react, react-dom |

The same test bans these in **core and data**: `Math.random`, `Date.now`/`new Date`, `performance.now`,
DOM/browser globals, timers, IO, and **transcendental `Math.*`** (`sin`, `pow`, `exp`, `log`…). Those are not
guaranteed bit-identical across JS engines. Use LUTs or integer math instead. A line containing
`determinism-ok` is exempt; use it only with a written reason. `tsconfig.core.json` repeats the guarantee at
the type level: core has no DOM lib, so `window` does not even type-check there.

## 3. Core Simulation Design

### 3.1 One reducer, commands in, events out

```ts
// src/core/run/reduce.ts (M1)
export function reduce(
  run: RunSaveState,
  cmd: GameCommand,
  content: ContentDB,
): { run: RunSaveState; events: DomainEvent[] };

export function createRun(choices: CreationChoices, meta: ReincarnationMetaState, content: ContentDB): RunSaveState;
export function concludeRun(run: RunSaveState, meta: ReincarnationMetaState, content: ContentDB):
  { meta: ReincarnationMetaState; summary: RunSummary };
```

- **Pure:** the input `run` is never mutated (tests deep-freeze inputs). The output is a new object that
  shares untouched branches structurally.
- **Total:** every `GameCommand` variant is handled. Invalid commands return the run unchanged plus a
  `{ type: 'denied', reason }` event. They never throw.
- **Effects are the only content mutation path.** Dialogue, quests, flaws, rewards and setbacks all emit
  `Effect[]`, which go through `core/rules/effects.ts:applyEffects(run, effects, content)`. One choke point,
  one test surface.
- **ContentDB is injected,** never imported. Tests can build tiny fixture databases, and core stays a leaf.

### 3.2 Time models

| Mode | Where | Clock | Persisted? |
|------|-------|-------|-----------|
| Free roam | diorama | none (tile-step commands) | position only |
| Slot commitment | calendar | discrete `slot` index 0..119 | yes |
| Turn-based combat | battle | integer timeline `clock` (CTB) | yes (`run.battle`) |
| Real-time minigames | minigame overlay | fixed 60 Hz ticks | input log only |

Real-time minigames run as pure sims, `init(params, seed, context) → step(state, inputs@tick) → result`.
The UI drives ticks from `requestAnimationFrame`, using an accumulator and a fixed step of 1/60 s. Inputs
are recorded with their tick. When the session ends, the UI dispatches
`{ type: 'resolve_minigame', inputs, endTick }`. The core **replays** the log from the seed stored in
`run.pending` and applies the result. The UI cannot fabricate a grade, and every minigame session is a
reproducible test case.

Since M4 this is `ui/bridge/minigame.ts`, the minigame driver. It opens the same session core will replay
(`openSession`, from `run.pending.seed`) and steps it with the core sim. Each fixed step calls `tick()`,
which stamps queued key presses and releases with the tick that consumes them. A key's second change in one
tick waits for the next, because a sim reads one change per key per tick. Puzzles send one move per step.
Abandon sends the tick it stopped on as `endTick`, and the replay aborts there too. The UI's session hash
must equal core's replay (R3): `tests/ui/minigameDriver.test.ts` checks it headlessly and
`tests/e2e/minigames.spec.ts` checks it through the real controls. Timing games wait on a ready card until
Begin or Space. Frozen pages (`?freeze=1`) never run the fixed step, and the debug hook advances them.

### 3.3 Determinism contract

1. **RNG:** `Rng` (xoshiro128**, verified against Vigna's C reference in `tests/core/prng.test.ts`). Seeds
   are strings hashed with cyrb128.
2. **Streams:** `run.rng` holds one state per `RNG_STREAMS` entry (`world`, `weather`, `rivals`, `combat`,
   `loot`, `minigame`, `scrutiny`, `npc`). Roll through `withStream(run.rng, 'combat', rng => …)`, which
   returns the updated streams. Adding a roll in combat never changes tomorrow's weather.
3. **Arithmetic:** HP, Qi, posture, merit and stones are integers. Round once per formula step with
   `Math.round` (deterministic). Multipliers are plain IEEE `*` and `/`, which are deterministic. No
   transcendental functions in outcome code. Pulse waves in minigames use a 256-entry integer sine LUT
   (`core/math/lut.ts`, M4).
4. **Ordering:** iterate arrays, never `Object.keys` of maps keyed by user input. Registries preserve
   authoring order.
5. **Presentation randomness** (lantern flicker, particle jitter, music phrasing) uses separate,
   non-persisted generators in `engine`/`audio` and never touches `run.rng`.

## 4. State Bridge (Zustand)

```ts
// src/ui/store.ts (M1 shape; M0 ships a stub with seed + preview slot)
interface GameStore {
  content: ContentDB;                     // built once at boot from src/data
  meta: ReincarnationMetaState;           // persisted under STORAGE_KEYS.meta
  run: RunSaveState | null;               // persisted under STORAGE_KEYS.run
  view: ViewState;                        // UI-only: open panels, camera yaw, selection. Never saved in run.
  events: DomainEvent[];                  // ring buffer (last 256)
  eventSeq: number;                       // monotonically increasing; consumers keep a cursor
  dispatch(cmd: GameCommand): void;       // → reduce() → set({ run, events }) → autosave at slot boundary
}
```

```
 ┌──────────┐  GameCommand   ┌────────────┐  reduce()   ┌──────────────┐
 │ React UI │ ─────────────▶ │  Zustand   │ ──────────▶ │  core (pure) │
 └────▲─────┘                │   store    │ ◀────────── └──────────────┘
      │ perceived selectors  └─────┬──────┘  {run, events}
      │                            │ eventSeq / cursor
      │                  ┌─────────┴─────────┐
      │                  ▼                   ▼
      │           ┌────────────┐      ┌─────────────┐
      └───────────│ engine/R3F │      │ audio dir.  │   (presentation reacts; never mutates run)
                  └────────────┘      └─────────────┘
```

### 4.1 Perception Firewall

Hidden truth lives in the run: `ItemInstance.flaws`, `DeclaredIntent.intent` (vs `shown`),
`RivalState.falsifiedMerit`, undiscovered `TraceRecord`s, and `AppraisalRecord.outcome`. The UI, engine and
audio **only** consume views from `core/scrutiny/perceive.ts`, which exposes `perceiveItem`,
`perceiveBattle` and `perceiveRivals`. Those functions copy the fields the character is allowed to know.

- `src/ui/bridge/selectors.ts` is the only UI module that calls them.
- A static test (`tests/architecture/boundaries.test.ts`, live since M1) fails if `src/ui|engine|audio`
  reference `.flaws`, `.falsified`, `falsifiedMerit`, `.corrupted`, `.appraisals` or `declared.intent`, or
  if any module other than `ui/bridge/selectors.ts` calls `perceive.ts`. M1's `perceiveRun` also feeds the
  bots and `__BOJS__.state()`.
- A property test (M5) checks that for 1,000 seeded items, `perceiveItem` never includes a `tell` for an
  unrevealed flaw.
- M4 adds `perceiveSession` (`core/scrutiny/perceiveMinigame.ts`). A minigame view carries the tells a
  character could see, and nothing else: ash smoke over a bad herb, a gauge needle that sticks, the shimmer
  of fresh ink on a doctored verse row, a vermilion outline once the flaw is known. It never carries the
  herb's flaw, the true lattice or the doctoring itself.
- `DomainEvent`s are designed firewall-safe. For example, `scrutiny` carries the *perceived* verdict, never
  the outcome.
- M8 adds `perceiveUncanny` (`core/scrutiny/perceiveSound.ts`) for the Heart Demon's phantom tell (docs/02
  §10.4). From Heart Demon 3 it lists the shown telegraphs that ring wrong, as `{ actor, shown }`, and
  nothing else. `selectUncanny` in `ui/bridge/selectors.ts` is its only caller, and `ui/audio.ts` its only
  consumer (the boundaries test enforces both). The ear can hear the lie; no panel ever shows it.

### 4.2 Presentation consumers

`engine` and `audio` subscribe with `useGameStore.subscribe(s => s.eventSeq, …)` and process each event
after their cursor. Hit-stop, camera shake and sound cues are keyed off events like
`{ type: 'battle', event: { kind: 'counter', outcome: 'counter' } }`. Hit-stop pauses the **engine's
animation clock** only. The turn-based sim has already resolved, so the presentation catches up.

### 4.3 Debug hook — `window.__BOJS__`

| Member | Since |
|--------|-------|
| `coreApiVersion`, `ready()`, `seed()`, `previewSlot()` | M0 |
| `state()` → perceived snapshot; `rawRun()` (dev only) | M1 |
| `dispatch(cmd)` → events | M1 |
| `capsule()` → `{ seed, creation, commands[] }` repro capsule | M1 |
| `events()` → stamped ring buffer (256); `eventSeq()` → its monotonic cursor | M1 |
| `newRun(overrides?)` dev quick-start (`?run=new` does the same at boot) | M1 |
| `renderInfo()` → `{ calls, triangles, frames }` of the last rendered frame | M2 |
| `scene()` → `'title' \| 'diorama'`; `audio()` → `{ state, muted, voices, sampleRate }` | M2 |
| `projectTile(x, y, dx?, dz?)` → page pixel of a tile's walking surface (pixel probes) | M2 |
| `teleport(zone, x?, y?)` / `setSlot(i)` (dev only; bypass the reducer and drop the capsule) | M2 |
| `battle()` → the perceived battle (shown telegraphs only) or null; `fighters()` → each fighter's sprite quad in page pixels | M3 |
| `startBattle(enc)` / `battleShot(shot \| null)` / `hideFighters(ids)` (dev only; a devTools patch, a held camera shot, fighters off the stage for pixel diffs) | M3 |
| `minigame()` → the open session: kind, tier, clock, done, `hash` (R3), input log, `endTick`, the perceived view and the outcome once resolved | M4 |
| `startMinigame(kind, tier?)` / `minigameAdvance(ticks)` → clock / `minigameInput(input)` (dev only; a devTools patch, fixed steps by hand, a key change or move through the driver) | M4 |
| `sect()` → the folk in this zone (name, tile, doing, eavesdrop), the shimmering subjects and the open panel | M5 |
| `creation()` → the creation step, draft and validation problems, or null | M6 |
| `meta()` → the reincarnation profile; `lastLife()` → the life last concluded; `scene()` may be `'wheel'`; `grantClues(ids)` / `setWeather(day, weather)` (dev only) | M7 |
| `audio.nodes()` → live Web Audio nodes (> 0 once the graph is built, muted or not); `audio.graph()` → buses, volumes, mute, toxicity low-pass, tinnitus and the score (scene, tension, mode, bpm, phrases). `audio()` still returns the status | M8 |
| `settings()` → the persisted settings, whether the modal is open, and the engine's live feel scales (`hitStop`, `shake`, `flash`, `vignette`, `grain`, `particles`, `pulse`, `dilation`) | M8 |
| `setAfflictions({ qiDeviation, heartDemon, toxicity, injury })` / `flourish()` (dev only; a devTools patch within the invariants, and the Breakthrough Flourish on screen with no sim change) | M8 |

URL parameters: `?seed=<string>` · `?freeze=1` (demand frameloop, no flicker, `preserveDrawingBuffer`, muted) ·
`?scene=title|diorama` (M2) · `?scene=battle-test&enc=<EncounterId>&shot=establishing|command|counter`
(M3, dev: a fresh run straight into a battle) · `?scene=minigame:<kind>&tier=<1–5>` (M4, dev: a fresh run
with that session open; meridian clears two blockages, pill refines the Qi Gathering Pill, scripture
studies the outer-sect sword manual) ·
`?zone=<ZoneId>&at=<x>,<y>&slot=<n>` (M2, dev: patch the run) · `?weather=<Weather>` (presentation
override) · `?mute=1`.

## 5. Run vs Meta Persistence

| | `RunSaveState` | `ReincarnationMetaState` |
|---|---|---|
| Scope | one life | the profile across lives |
| Key | `bojs.run.v1` | `bojs.meta.v1` |
| Written | autosave after every `slot_advanced`, on entering/leaving battle, on run end (then deleted) | on run end |
| Reads the other? | **never** after creation; memory echoes are *copied in* at `createRun` | never reads a run; consumes `RunEndRecord` in `concludeRun` |
| Contains | calendar, rng streams, character, inventory, merit ledger, social, rivals, world, pending, battle, carried echoes, stats | unlocks, knowledge pool, scripture fragments, remembered clues, karma, history (≤50) |

**Settings** (M8) belong to neither. `bojs.settings.v1` holds the player's quality preset, volumes, mute and
accessibility switches (`ui/settings/settingsState.ts`). Each field is validated on load and falls back on
its own, so a corrupt or older blob never breaks the boot. A new life keeps them. `?mute=1` and `?freeze=1`
mute a session without saving it.

**Ironman by default.** There is one run save and no manual save-scumming. Leaving mid-slot resumes at the
last slot boundary, or the last battle snapshot. A dev flag enables save slots.

**Write protocol:** serialise, then `validate`, then write `key.tmp`, then write `key`, then delete
`key.tmp`. On load, an unparsable `key` with a valid `key.tmp` triggers recovery. Because `key.tmp` is
written first and deleted last, a valid one is always the newest write, so it wins and is promoted to
`key` (`src/ui/bridge/storage.ts`). A corrupt or invalid `key` is moved to `key.bak` for bug reports. The
store also keeps the command log beside the run (`bojs.run.v1.capsule`) so `capsule()` survives a reload.
Until M7's `concludeRun` consumes the `RunEndRecord`, the ended run stays saved (the end screen survives
a reload) and a new run overwrites it.

**Versioning:** every root has `schemaVersion`. `persistence/migrate.ts` holds `MIGRATIONS[v] = (old) => v+1`.
A save from a *newer* version is refused and kept as `key.bak`. Validation is hand-written structural guards
that return `string[]` problems; no runtime schema dependency.

**Export/import:** saves are plain JSON, copyable to the clipboard from the pause menu. Players and agents
can paste a run into a bug report. `tools/run-sim.ts --load save.json` resumes it headlessly.

**Size budget:** a run save stays below 200 KB, with `battle.log` and `ledger` capped.

## 6. Error Handling

- Content bugs (unknown ids, malformed maps) **throw at registry build time**, at boot or in tests, never
  mid-run.
- `reduce` never throws on player input. Impossible internal states throw `InvariantError`, so the bug is
  caught in tests rather than corrupting a save.
- `assertNever` closes every discriminated-union `switch`.

## 7. Testing Strategy

### 7.1 Pyramid

| Layer | Runner | Examples | Speed budget |
|-------|--------|----------|--------------|
| Unit | Vitest | rng vectors, calendar math, Wu Xing, formulas, modifiers | < 2 s total |
| Content integrity | Vitest | unique ids, references resolve, matrix invariants, zone maps legal | < 1 s |
| Architecture | Vitest | import boundaries, determinism bans, firewall leak scan | < 1 s |
| Docs consistency | Vitest + `docs:check` | schema mirrors equal source; index links resolve | < 1 s |
| Simulation | Vitest | 116-slot bot runs, 1,000-seed combat fuzz, rival balance bands, golden replays | < 20 s |
| Browser | Playwright | boot, scene readiness, pixel probes, minigame input loop | < 60 s |

### 7.2 Conventions

- Test files mirror source paths: `src/core/combat/resolve.ts` → `tests/core/combat/resolve.test.ts`.
- **Golden values over snapshots.** Pin small explicit numbers (`[11520, 0, 5927040…]`), not 500-line
  snapshot files an agent can't review.
- **Seeds are literals** in tests (`'jade-0001'`). Never derive a seed from time.
- **Deep-freeze** reducer inputs in tests to catch mutation.
- **Bots:** `tools/lib/bots.ts` implements `(perceivedRun, botRng, content) => GameCommand[]` (candidates
  in priority order); `tools/lib/sim.ts` applies the first one the reducer accepts and asserts every run
  invariant (`core/run/invariants.ts`) after every command. They live under `tools/` so the
  `tools/run-sim.ts` CLI and the `tests/sim/` gate share them. The cautious bot rests and cultivates. The
  greedy bot Deep-Draws, swallows pills and presses expeditions (from M5 it also buys the black market and
  duels). The random bot fuzzes legal and illegal commands. Bots see only perceived state, which also
  tests the firewall, and their randomness never touches `run.rng`.
- **Golden replays:** `tests/fixtures/replays/*.json` = `{ seed, creation, commands, expectHash }`, where
  `expectHash = stateHash(finalRun)` = `hashHex(canonicalJson(finalRun))` (`core/util/json.ts`: keys
  sorted, so the hash never depends on property order). `commands` holds every attempted command,
  denials included. Record with `node tools/run-sim.ts --seed <s> --bot <b> --record <file>` and check
  with `--replay <file>`. A deliberate balance change updates the hash in the same commit, with a
  one-line reason in the message.

### 7.3 Browser verification

- Start with `?freeze=1`: demand frameloop, DPR 1, `preserveDrawingBuffer: true`. Wait for
  `window.__BOJS__.ready()`.
- **Pixel probes beat screenshot diffs.** Draw the WebGL canvas into a 64×64 2D canvas, then assert
  statistics: non-blank (luma σ > threshold), night darker than day, the battle arena's left half shows
  enemy sprite alpha, and so on.
- Full screenshot baselines are reserved for a few hero shots, with a 2% pixel tolerance. SwiftShader
  output can differ from GPUs.
- Screenshots meant for humans use `deviceScaleFactor: 2`. Machine checks use 1.

### 7.4 Commands

| Command | What it does |
|---------|--------------|
| `npm run typecheck` | `tsc --noEmit` for the full project **and** the DOM-free core project |
| `npm test` | `vitest run`: all Node tests |
| `npm run docs:check` / `docs:sync` | verify or regenerate doc mirrors |
| `npm run verify` | typecheck + test + docs:check, the gate for every change |
| `npm run test:e2e` | Playwright with `--trace off` (auto-starts Vite on :5179) |

### 7.5 Docs as tested artefacts

`docs/07` embeds each schema file between `<!-- mirror: path -->` and a fenced block.
`tests/docs/doc-mirrors.test.ts` fails if any block differs from its file, or if a schema file has no
mirror. Edit the `.ts` file, run `npm run docs:sync`, and commit both together.

## 8. Claude Code Workflow

**Session start.** Read `CLAUDE.md`, then the Module Index in `docs/README.md`, then only the docs your
task touches. Run `npm run verify` to confirm a green baseline.

**Adding content** (for example a new manual):
1. Add the `TechniqueDef`s and the `ManualDef` to their registry files in `src/data/`.
2. Run `npm test`. Integrity tests catch dangling ids, bad stance lists, and missing counter-art `answers`.
3. If the content introduces a *new shape*, edit `src/core/schema/*.ts` first, then run `npm run docs:sync`.

**Adding a system:**
1. Pure module in `src/core/<system>/` with an explicit `ContentDB` parameter.
2. Unit tests, plus a bot-driven sim test if it touches the calendar.
3. Wire it into `reduce`/`pipeline` through a new `GameCommand`/`DomainEvent` variant, then add schema and docs.
4. Presentation last: a selector, then a component, then a Playwright probe.

**Definition of done (every change):** `npm run verify` is green. New logic has tests. Docs that quote
changed numbers are updated. No new `determinism-ok` without a reason. No new pending-reference entries
without a milestone.

**Context hygiene:** files stay under about 400 lines. One registry per file. Data tables are preferred over
code branches. Every module starts with a header comment naming its spec section.
