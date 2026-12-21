# 08 — Implementation Roadmap

> Ten milestones from contracts to release candidate. Each one ends in a **verification gate**: commands
> that must pass and artefacts that must exist. A milestone is done when its gate is green, not when its
> features "seem to work".

## 1. Principles

1. **Headless first.** Every system lands as a pure `src/core` module with tests before it gets pixels or
   sound. The game must be *playable by a bot* before it is playable by a person.
2. **Vertical slices over horizontal layers** from M2 on. Each milestone produces something a human can
   look at (Playwright screenshot) *and* something a test can prove.
3. **Contracts before content.** Schemas, mirrors and integrity tests exist (M0), so content authoring is
   data entry against a checker.
4. **Burn down the pending ledger.** Each milestone names the `PENDING_REFERENCES` entries it resolves.

## 2. M0 — Scaffold & Contracts ✅

**Delivered:**

| Area | Artefacts |
|------|-----------|
| Toolchain | `package.json` (Vite 8, TS 7 strict + `noUncheckedIndexedAccess`, React 19, three 0.187, R3F 9, postprocessing 6 / @react-three/postprocessing 3, Zustand 5, Vitest 5, Playwright 1.66); `tsconfig.json` + DOM-free `tsconfig.core.json`; `vite.config.ts`; `playwright.config.ts` |
| Contracts | `src/core/schema/*`: 12 files, every type in docs/07, mirrored and test-enforced |
| Core runtime | `rng/` (xoshiro128**, cyrb128, FNV-1a, named streams, `fork`, `deriveState`), `calendar/time.ts`, `wuxing.ts`, `content/registry.ts`, `constants.ts`, `assert.ts` |
| Data | roots (7), stances + counter matrix, quality tiers (5), realm layers (9), typed samples for every content type, pending-reference ledger |
| Engine | TAPA rasteriser (`sprites/pixelArt.ts`), first sprite (outer disciple), asset manifest schema, `DioramaPreview` (billboard sprite casting a silhouette shadow, flickering lantern, tilt-shift, bloom, AgX, vignette) |
| Audio | pure pentatonic theory (`score/pentatonic.ts`) + slot → mode map |
| UI | Zustand store stub, title/HUD, `window.__BOJS__` debug hook, `?seed=` / `?freeze=1` |
| Tools | `tools/sync-doc-mirrors.ts` (`docs:sync` / `docs:check`) |
| Tests | PRNG golden vectors (verified against Vigna's C reference), calendar, Wu Xing, registry, data integrity, samples reference integrity, architecture boundaries + determinism bans, TAPA, pentatonic, smoke, doc mirrors, Playwright boot probe |
| Docs | this suite (README + 01–08) |

**Gate (all green at M0 close):** `npm run typecheck` · `npm test` · `npm run docs:check` ·
`npm run test:e2e`.

## 3. Milestones M1–M9

### M1 — Headless Run Skeleton ✅
**Goal:** a complete 116-slot run, played by a bot, with saves.
- `core/run/createRun.ts`, `reduce.ts`, `pipeline.ts` (docs/03 §3.3); `rules/modifiers|conditions|effects.ts`.
- Weather generation plus guarantee windows (docs/03 §2). Calendar advance with Dawn ticks.
- Activities stubbed with **auto-resolve** outcomes (no minigames yet). Chores, rest and a stub expedition.
- `character/derive.ts` (docs/05 §3.1). Persistence: serialise, validate, migrate (docs/01 §5).
- `content/validate.ts`: cross-registry reference checks at build time.
- `tools/run-sim.ts --seed X --bot cautious` prints a run summary.
- Store bridge: `dispatch` → reduce → autosave; debug hook `state()`, `dispatch()`, `capsule()`.

**Gate:**
- Bots complete 1,000 seeds with no `InvariantError`.
- Free actions never advance the slot (property test).
- 3 golden replays are pinned.
- A save round-trip deep-equals.
- Weather guarantees hold for 10,000 seeds.

**Delivered (M1 close):**

| Area | Artefacts |
|------|-----------|
| Rules | `rules/modifiers.ts` (all sources, `when` filter, highest faction rank only), `conditions.ts`, `effects.ts` (the one mutation path) with `inventory.ts`, `setbacks.ts`, `cultivation.ts`, `vitals.ts`, `context.ts` |
| Run | `run/createRun.ts` + `creation.ts` (validation), `reduce.ts`, `pipeline.ts` (`endSlot`), `activities.ts`, `freeActions.ts`, `minigameStub.ts`, `battleStub.ts` (replaced by `run/battle.ts` at M3), `assessmentStub.ts`, `yields.ts`, `selectors.ts`, `invariants.ts`, `replay.ts` |
| Calendar | `calendar/weather.ts` (Markov table + guarantee post-pass), `calendar/advance.ts` |
| Character | `character/derive.ts` (docs/05 §3.1), `character/afflictions.ts` |
| Content | `content/validate.ts` (namespaces, every reference, structural rules); `src/data/contentDb.ts` `buildContentDB()`; authored `setbacks.ts` (5 M1 setbacks), `minigames.ts` (Meridian Circulation), `originGear.ts` |
| Firewall | `scrutiny/perceive.ts` (`perceiveRun`, `perceiveItem`, `perceiveRivals`) and the static leak scan |
| Persistence | `persistence/guards.ts`, `validate.ts`, `migrate.ts`, `serialize.ts` (pure); `ui/bridge/storage.ts` (`.tmp`/`.bak` protocol) |
| Tools | `tools/run-sim.ts` (`--seed`, `--bot`, `--record`, `--replay`, `--seeds`), `tools/lib/bots.ts`, `tools/lib/sim.ts` |
| UI | `ui/store.ts` (bridge, 256-event ring buffer, autosave, capsule), `ui/bridge/selectors.ts`, `ui/debugHook.ts` (`state`/`dispatch`/`capsule`/`events`/`eventSeq`, dev `newRun`/`rawRun`), `ui/RunPanel.tsx` HUD |
| Tests | rules, run, calendar, character, content, scrutiny, persistence, store and storage units; the free-action property test; 3 × 1,000-seed bot fleets; 3 golden replays; `tests/e2e/run.spec.ts` |

**M1 notes:**
- Pending ledger: `item.wpn_rusted_dagger`, `item.manual_nameless_fragment` and `manual.nameless_fragment`
  were authored early (origins start with them). The ledger moved to `tests/data/pending.ts` and now
  covers the whole ContentDB.
- Stubs that later milestones replace: the auto-resolved minigames (M4 replays inputs), the one-roll
  battle stub (M3), the solo stub Assessment with a 400-merit cutoff (M6), and the 50 % ± skill check
  stand-in (M6). A lethal stub defeat costs injury +2 rather than death; two of them cripple.
- Rest mends only light injuries (≤ 1); heavier ones wait for M4 treatment, so bots avoid expeditions
  when hurt.
- 1,000-seed fleets at M1 close: cautious promoted 1,000; greedy promoted 863 / crippled 137; random
  crippled 868 / promoted 91 / abandoned 27 / missed cutoff 14. Cautious averages Layer 7.8, so the
  cultivation yields are generous; tune them with the real minigames in M4 and the rival bands in M5.

### M2 — Diorama Slice ✅
**Goal:** walk the Bamboo Dormitories and Outer Courtyard in HD-2D, with time of day.
- The ASCII zone builder: `engine/diorama/plan.ts` (pure: culling, ramps, water, roofs) feeding
  instanced meshes for terrain, cliffs, stairs and roofs. Normals, billboards, water shader.
- `LightingPreset`×4, weather visuals, lantern flicker. Asset manifest plus `tools/render-sprite.ts`.
- Free-roam tile movement (core walkability), examine labels, zone exits.
- Audio engine skeleton: unlock on gesture, guzheng patch, slot gong.

**Gate:**
- Manifest completeness test.
- Playwright probes: night luma < day luma; the sprite silhouette casts a shadow (probe the ground
  under the sprite).
- Draw calls ≤ 150.
- Screenshots of both zones at all 4 slots attached to the PR.

**Delivered (M2 close):**

| Area | Artefacts |
|------|-----------|
| Core | `world/zones.ts` (walkability, stairs, exits, `EXAMINE_REACH`); reducer `step` / `interact` (free: never advance the slot) and the `examined` event; `run/devTools.ts` (`devTeleport`, `devSetSlot`); `CORE_API_VERSION` 0.3.0 |
| Data | `data/zones.ts`: the Bamboo Dormitories (28×18) and the Outer Courtyard (30×20), dense height-digit maps with bidirectional exits and 6 interactables each |
| Assets | `engine/assets/manifest.ts` (24 sprites, 25 props, 3 arenas, 4 lighting presets, 5 weather visuals); paper-doll sprite toolkit (`sprites/paperDoll.ts`) and the named NPCs; `tools/render-sprite.ts` (PNG sheets, `tools/lib/png.ts`) and `tools/lib/terrainSheet.ts` |
| Engine | `SceneDirector.tsx` (Canvas, freeze mode, render probe), `DioramaScene.tsx`, `PostFX.tsx` (tilt-shift, bloom, grade, AgX, vignette, grain); `diorama/` `plan`, `terrainArt` (16×16 procedural textures + normal/roughness), `terrainMaterial` (per-instance side mask and cutaway clamp), `Terrain`, `Roofs` (fade + front-wall cutaway), `Water` (GLSL), `Billboards` (alpha-tested sprites with silhouette shadows), `Player` (tile/stair tween), `Lighting` (presets × weather × moon phase, ≤ 6 lanterns + hero lantern), `Weather` (rain, storm, mist, lightning), `Framing` (desk, light pool, skirts), `Labels` (ink labels with ⧗ seal); `renderInfo.tsx` |
| Audio | `audio/engine.ts` (gesture unlock, master bus, compressor, procedural reverb IR, mute, headless no-op), `patches/guzheng.ts` (Karplus–Strong with pitch bend), `patches/gong.ts` (singing-bowl partials), `score/cues.ts` (pentatonic mode per slot), `director.ts` (DomainEvent → cues, ambient phrases) |
| UI | `App.tsx` title card and "Enter the Sect"; `DioramaHud.tsx` (zone plaque, day/slot/moon/weather, examine toast, Rest ⧗, Examine, Sound, details drawer); `controls.ts` + `useDioramaControls.ts` (WASD/arrows with held-key repeat, E/Space, M, label clicks); `sceneParams.ts`; `audio.ts`; debug hook `renderInfo()`, `scene()`, `audio()`, `projectTile()`, dev `teleport()` / `setSlot()` |
| Tests | `data/zones`, `core/world/walk`, `core/run/devTools`, `engine/manifest`, `engine/paperDoll`, `engine/plan`, `audio/patches`, `audio/cues`, `ui/controls`, `ui/sceneParams`, store `devPatch`; `tests/e2e/diorama.spec.ts` (night luma, sun-shadow direction, draw budget in both zones and three weathers, walking the exit, examining, audio unlock) |

![Both zones at Dawn, Morning, Afternoon and Night](./media/m2/slots.jpg)
![Infirmary roof fade with mist and the koi pond; storm at night; title card](./media/m2/showcase.jpg)

**M2 notes:**
- Gate results at close: `npm run verify` green (45 Vitest files, 499 tests; both typechecks;
  19 doc mirrors in sync); `npm run test:e2e` 11/11. Every shot draws 49–55 calls and 10.6k–12.8k
  triangles (budget 150 / 120k).
- Screenshots: no PR was opened, so the 2× captures live in `artifacts/m2/` (git-ignored) and the
  compact sheets above. `?scene=diorama&freeze=1&zone=…&at=x,y&slot=n&weather=…` reproduces any of them.
- Shadow probe: rather than the ground under a sprite, `diorama.spec.ts` compares dormitory floor tiles in
  the lee of the west wall against open tiles in the afternoon (≈ 0.6 luma ratio), with morning as the
  control (≈ 1.0). It probes the same shadow map without depending on a sprite's few dark pixels.
- Facings: the camera looks from the south-east, so S and E show a three-quarter front and N and W a back.
  Sprites author the front only; `paperDoll.ts` derives the back, and E/W mirror (docs/02 §3.2 updated).
- Exposure: the presets are authored as display colours, so `Lighting.tsx` scales them per slot
  (`EXPOSURE`: night sun ×5, hemisphere ×9) to suit three.js physical light units. A non-shadowing hero
  lantern follows the player so night stays readable.
- Front walls under a roof are clamped to a 0.35-unit stub in the vertex shader (`uCut`) when the player
  is inside; translucent walls read as ghosts. Roofs fade to 15 % and stop casting shadows.
- Water foam uses a baked shore-distance mask (`plan.shore`), not a depth pre-pass. Terrain batches by
  terrain kind, not by (kind, height). Only the sun casts shadows (budget: ≤ 2 shadow casters).
- Deferred: footstep and UI SFX beyond the gong and guzheng (M8); NPC schedules on the map (M5).
- Under SwiftShader (software GL in CI) the live diorama runs at about 3 fps; checks use `?freeze=1`.

### M3 — Combat ✅
**Goal:** the stance-and-telegraph battle, end to end.
- `core/combat/` (timeline, declare/execute, matrix resolution, formulas, statuses, posture, Flow,
  phantoms, affliction rules). AI kinds.
- `BattleScene` with a 3-arena MVP (stone ring, forest clearing, back alley), camera shots, intent
  banners, timeline bar.
- Feel v1: hit-stop, sparks, shake.
- Content: player basic set, 6 enemies, 8 encounters. Resolves `tech.talisman_fireburst` and
  `item.wpn_rusted_dagger`.

**Gate:**
- Golden damage tests.
- Matrix/Counter-Art invariants.
- Bot win-rate bands (docs/05 §9).
- 2v3 party battles pass.
- Firewall: no `intent` leak.
- Playwright: battle boots, enemy-side alpha probe.

**Delivered (M3 close):**

| Area | Artefacts |
|------|-----------|
| Core | `combat/` `timeline` (CTB, `TIMELINE_BASE` 10,000), `formulas` (damage, pierce-guard, posture, Stagger, Wu Xing riders, Flow), `resolve` (matrix, Counter-Arts incl. the reflected-moon art), `turn` (declare/execute, phantoms, statuses), `ai` (sequence / weighted / rules, ally brains), `player`, `setup`, `stats`, `invariants`; `run/battle.ts` replaces the M1 stub (start, commands, belt items, spars, rewards, loot, lethal defeat); `scrutiny/perceiveBattle.ts` (shown faces only); `devStartBattle`; `CORE_API_VERSION` 0.4.0 |
| Data | `techniques.ts`, `manuals.ts`, `intents.ts` (telegraphs written as predicates that follow the actor's name), `enemies.ts` (6), `encounters.ts` (8 across 3 arenas), `items.ts` (weapons, talismans, belt pills); `tech.talisman_fireburst` leaves the pending ledger |
| Assets | `sprites/poses.ts` + `discipleCombat.ts` (stance poses, attack, hurt, stagger, cast), `enemies.ts` (four new enemy sprites, TAPA frames), arena props as sprites (`props/arena.ts`); `arenas.ts`: three 24 × 16 text-authored stages with formation slots, shots and arena lighting |
| Engine | `battle/` `BattleScene` (stage built by the diorama's own builder), `stage` (pure staging), `Fighters` (sheets, charge rings), `Overlay` (plates, intent banners 斩诈掌咒击, pops, backlash vignette), `BattleCamera` (establishing → command → counter, DepthOfField focus pulls, trauma shake), `probe`; `feel/` `clock` (hit-stop 90 / 140 / +50 ms, 1.15× catch-up), `trauma`, `beats` (choreography), `director`, `Sparks`; `SceneDirector` ink-wash swap that keeps the diorama mounted |
| Audio | `patches/strike.ts` (parry clang, Qi burst, talisman ignition, impact, war drum); `score/battle.ts` (cues timed to the stage's beats and hit-stops, perceived tension, drum pulse); battle start/end stingers in `score/cues.ts`; the drum replaces the ambient line in battle |
| UI | `combat/` `BattleHud` (plaque, result hold 胜败遁, toasts), `Timeline` (turn order with hover reorder preview), `CommandPanel` (vitals with the toxicity-capped Qi bar, Flow pips, four stances with cost, Counter-Art and outcome against the incoming telegraph, techniques, belt, wait, flee, targets, log), `useBattleStage`; autosave on battle start and end; `?scene=battle-test&enc=&shot=`; debug hook `battle()`, `fighters()`, dev `startBattle()` / `battleShot()` / `hideFighters()` |
| Tests | `core/combat/` (timeline, formulas, party 2v3), `core/scrutiny/perceiveBattle` (firewall with phantoms), `data/integrity`, `sim/combat.balance` (1,000 seeds per band), `engine/feel`, `engine/battleStage`, `audio/battle`, `ui/store` (battle autosave); `tests/e2e/battle.spec.ts` |

![The three arenas in the command phase, and the counter shot](./media/m3/arenas.jpg)
![A live Counter-Art: the counter shot with 反, 崩 and vermilion sparks; then Zhao staggered](./media/m3/counter.jpg)

**M3 notes:**
- Gate results at close: `npm run verify` green (53 Vitest files, 577 tests; both typechecks; 19 doc
  mirrors in sync); `npm run test:e2e` 21/21. Every arena and shot draws 46–62 calls and about 8.1k
  triangles (budget 150 / 120k).
- Balance (1,000 seeds per band): a perfect telegraph reader wins 100 % of the outer-court spar, the
  foothill ambush and the Assessment-tier duel; a uniform-random policy wins 28.9 %, 17.0 % and 3.1 %.
  The gate asks for a gap of at least 50 pp with zero battle-invariant errors.
- Enemy-side alpha probe: `battle.spec.ts` diffs the canvas with the enemies taken off the stage
  (`hideFighters`). Over 95 % of the changed pixels lie left of centre, and inside each enemy's sprite quad
  only part of it changes (alpha-cut sprites, not opaque cards). The hero's diff lies on the right.
- Hit-stop holds the stage clock, not the HUD: pops and plates run on real time. Battle sound mirrors the
  stage clock (`stageToReal`), so a clang lands on the frame its sparks fly; a test pins the two timing
  tables equal.
- One EffectComposer at a time: the diorama's post stack unmounts while a battle is shown, and the battle
  swaps TiltShift for a DepthOfField focus pull (half resolution).
- The ink-wash crossfade is 400 ms (200 ms in, swap under full ink, 200 ms out) and instant under
  `?freeze=1`. When the core ends a battle with the final blow, the stage holds the last perceived battle
  for 2.2 s behind the result banner.
- Screenshots: the 2× captures live in `artifacts/battle/` (written by the spec) and `artifacts/m3/`
  (git-ignored), with the compact sheets above. `?scene=battle-test&enc=<id>&freeze=1&shot=<shot>`
  reproduces the frozen ones.
- Deferred: party allies in the HUD (the engine and staging are party-ready); keyboard shortcuts for
  commands; the full M8 score.

### M4 — Minigames & Setbacks ✅
**Goal:** all five minigames, replayed by core, plus the full setback model.
- `core/minigames/*` sims, generators, solvers. Integer sine LUT. `resolve_minigame` replay.
  Practiced Routine.
- React/canvas UIs for the five games, input capture at fixed ticks.
- `core/setbacks/*` (stages, cures, natural decay, limb rules, run-ending thresholds).
- Content: 6 recipes, 4 manuals with lattices. Resolves `item.herb_jade_lotus` and
  `item.pill_heart_protecting`.

**Gate:**
- 1,000-seed replay determinism per minigame.
- Perfect bot → S, idle → F.
- Generators always solvable or unique; doctored lattices behave as specified (docs/04 §5.2).
- Playwright: each minigame boots via `?scene=minigame:<kind>`, and a scripted input log reaches a
  result screen.

**Delivered (M4 close):**

| Area | Artefacts |
|------|-----------|
| Core | `math/lut.ts` (256-entry Q12 integer sine; no `Math.sin` in core); `minigames/` `framework` (grades, tiers, input-log validation), `qiGathering`, `bodyTempering`, `pillRefining`, `meridian/` (`generate`: planted circuit then distractors; `sim`), `scripture/` (`glyphs`, `solve`: exact-cover counter, `generate`: unique lattices and doctored copies by intercalate swap, `sim`), `session` (open / step / hash / `replaySession` / `routineResult`); `run/minigames.ts` replaces the M1 stub (`commit_activity` opens a session from `run.pending.seed`, `resolve_minigame` replays the log, `auto_resolve_minigame` is the Practiced Routine); `run/checks.ts`; `setbacks/` (`rest`, `treatment`, `meditation`, `tribulation`); refined pills scale potency and toxicity; `scrutiny/perceiveMinigame.ts` (tells only); save schema v2 with migration; `tempering` event, and `cured` names its meridian; `devStartMinigame`; `CORE_API_VERSION` 0.5.0 |
| Data | `minigames.ts` (5 kinds × tiers 1–5), `recipes.ts` (6), `setbacks.ts` (6 SetbackDefs, limb rules), 4 manuals with `puzzle` lattices (+ the Nameless Fragment), herbs, refined pills and doctored manual copies in `items.ts`; `item.herb_jade_lotus` and `item.pill_heart_protecting` leave the pending ledger |
| UI | `bridge/minigame.ts` (the driver: opens the session core will replay, stamps key changes with the tick that consumes them, resolves with the log); `minigames/` `MinigameOverlay` (ready card, live score, Auto-Resolve [C], Abandon), `QiGatheringView` (ring, pulse strip, lungs with the Deep Draw line, backlash), `BodyTemperingView` (form lane, hit zone, tension needle, tears), `PillRefiningView` (phase track, cauldron, heat gauge with band and blowout line, drop prompt, dross, ash smoke, sticking needle), `MeridianCirculationView` (body diagram, channel states, route, spare moves), `ScriptureStudyView` (parchment lattice, verse marks, smudges, fresh-ink shimmer, vermilion seal, 印 marks, hints), `ResultScreen`, `fixedStep` (1/60 s accumulator), `keys`; `?scene=minigame:<kind>&tier=`; debug hook `minigame()`, dev `startMinigame()` / `minigameAdvance()` / `minigameInput()` |
| Audio | `patches/craft.ts` (cauldron crackle, herb hiss, blowout, breath chime, bamboo tick); `score/minigame.ts` (cues diffed from perceived frames); `director.craft()` |
| Tools | `tools/lib/players.ts` (perfect / idle / greedy / random players that read only the perceived session); the bots play real sessions and auto-resolve once practiced |
| Tests | `core/minigames/` (replay: 1,000 seeds per kind; players: perfect → S, idle → F, Deep-Draw spam → F with catastrophe and QD; meridian and scripture properties over 10,000 seeds), `core/math/lut`, `core/run/crafts`, `core/setbacks/*`, `sim/bots.cautious` (pacing band), `ui/minigameDriver` (R3 headless), `audio/minigame`; `tests/e2e/minigames.spec.ts`; `run.spec.ts` now goes through the session screen |

![The five minigames mid-session, and a result screen](./media/m4/minigames.jpg)

**M4 notes:**
- Gate results at close: `npm run verify` green (64 Vitest files, 672 tests; both typechecks; 19 doc
  mirrors in sync); `npm run test:e2e` 27/27.
- R3: each Playwright minigame test plays a perfect player's log through the real controls (the keyboard
  for timing games; clicks on points, cells, glyphs and seals for puzzles). Then it checks in Node that
  `replaySession` of the UI's own log hashes to the UI's session, that the grade and score match, and that
  `stateHash` of the run the page resolved to equals `reduce` of that `resolve_minigame`. A sixth test
  abandons a cauldron mid-session and replays to the same hash. All five reach S.
- Properties (10,000 seeds per manual, tier and copy kind): every meridian puzzle has a legal planted
  circuit and the sim reaches success on it. A clean lattice has exactly 1 solution. `inverted_meridian`
  and `tampered_line` copies have exactly 1 solution, and it is not the truth. `missing_verse` copies have
  exactly 2. Under 1 % of readings regenerate from a forked seed.
- Pacing (300 seeds per bot; bots play every session with the scripted players): cautious, Layer p10 7 /
  median 9 / p90 9, all promoted; greedy, 6 / 7 / 8, 32 of 300 crippled; random, 1 / 2 / 4. The perfect
  player is "exceptional" by docs/04 §1 (VII+). The cautious fleet asserts a median of 6–9. M9 tunes the
  balanced-player target (V–VI by Day 29).
- Golden replays were re-recorded once (the M4 core commit): real sessions and the Practiced Routine
  replace the M1 auto-resolve stub. Events are not part of the run state, so the later `tempering` and
  `cured.meridian` event fields left the hashes unchanged.
- Deviations from docs/04, kept deliberately:
  - The meridian score is 0.55 + 0.45 × efficiency, where efficiency = spare ÷ (moveLimit − planted
    length). The doc's 0.7 + 0.3 × spare/moveLimit puts every success at B or better and S almost
    out of reach.
  - A Deep Draw counts double for yield, but backlash grows fast, so greed gains are modest and spam is
    a catastrophe (QD +1).
  - Doctored copies swap one intercalate (a 2 × 2 sub-square) of the true lattice.
  - A clear moves each targeted meridian one step toward open.
  - A refined pill's potency scales vitals, cures, cultivation and tempering, not combat modifiers.
- Treatment: until NpcDefs and schedules arrive (M5), the cure table names the physician (Physician
  Su, Elder Wen). Paying with a favor needs one that physician owes (`social.favors`).
- Not yet: Calm-Heart Incense (Pill Pavilion, M5 merchants). The cells of a manual the character does
  not know yet are not kept between sessions.
- UI: timing games wait on a ready card (Begin or Space) so a session never starts behind a modal. The
  header shows what a timing session has earned so far, not a projected grade, because scores
  accumulate. A key that changes twice in one tick has its second change stamped on the next tick, so
  the log is exactly what was simulated. Under `?freeze=1` nothing steps unless
  `__BOJS__.minigameAdvance` asks.
- Screenshots: the 2× captures are written by `minigames.spec.ts` to `artifacts/m4/` (git-ignored).
  `?scene=minigame:<kind>&tier=2&freeze=1` reproduces each starting state.
- Deferred: pointer input for Body Tempering and the cauldron (Qi Gathering takes the pointer); the
  Inheritance trial (M7); the full M8 score.

### M5 — The Living Sect ✅
**Goal:** rivals, economy, scrutiny, and all eight zones.
- Rival simulation, sabotage, traces, exposure (docs/03 §5). Merchants, restock, flaw rolls.
- `core/scrutiny/*` plus `perceive.ts` (Perception Firewall). Appraisers and bribery.
- Remaining 6 zones, 9 NPCs plus schedules and eavesdrops, 10 chores, 3 expeditions.
- Balance harness `tools/balance.ts` + `tests/sim/rivals.balance.test.ts`.
- Resolves the zone, NPC and `obj.*` pending entries.

**Gate:**
- Rival balance bands (docs/03 §5.5).
- Firewall static scan and property test.
- Zone maps legal and reachable.
- Playwright tour of every zone.

**Delivered (M5 close):**

| Area | Artefacts |
|------|-----------|
| Core | `rivals/` `simulate` (weights × situation on the 'rivals' stream, endSlot step 1), `standings` (projected Day 30 score), `sabotage` (targeting; commit then land; caught in the act), `pendingSabotage`, `traces` (concealment + paranoia/5, search, discovery), `stakeout` (+20 on traces laid in the zone that day), `expose`, `accuse`; `scrutiny/` `check` (the d21 look, three bands, exact active-check odds), `scrutinize` (things, wares, sites, traces, a rival's weapon; +5 closer look), `appraise` (domain-gated, fee or favor, bribed verdicts inverted), `lines`, `perceiveWorld` (found or sensed traces, presence, markets, looks); `world/` `merchants` (Dawn restock on 'loot', flaw rolls, buy never stacks), `schedules` (folk take posts per slot, overrides by day), `presence` (reach: examine 1, talk 2, eavesdrop 3), `social` (talk opens a dialogue; eavesdrop is an active check, a critical failure is noticed), chores and expeditions grown to the sect's ten and three; save schema v3 with migration; `devSetSlot` re-resolves schedules; `CORE_API_VERSION` 0.6.0 |
| Data | `zones/` the eight zones (six new: Martial Grounds, Spirit Herb Garden, Scripture Pavilion, Contribution Hall, Black Market, Mountain Gate); `npcs.ts` (9 sect folk with schedules and 12 eavesdrops), `rivalNpcs.ts` + `rivals.ts` (6 rivals: weights, aggression, methods, targeting) + `rivalCombat.ts` (their spar kits); `sabotage.ts` (7 methods with sites, traces, planted flaws and `vsRival`); `merchants.ts` (Contribution Hall, Pill Pavilion counter, Black Market, Mo's garden stall); `chores.ts` (10), `expeditions.ts` (3), `dialogues.ts` (15 openers), `knowledge.ts`, `flaws.ts`, `sectItems.ts`; the ledger drops `zone.black_market`, `zone.contribution_hall`, `zone.mountain_gate`, `obj.moon_drinking_pool` and five NPCs (23 → 14 entries) |
| Engine | `sprites/sectFolk.ts` (7 sect folk) and `rivalFolk.ts` (5 rivals with battle strips; Zhao kept his M3 art); `props/sect.ts` (drum, appraisal table, cauldron, garden stall, compost heap, copy and ledger desks, stone marker, lantern stall, herb-bed ground decal, gate archway); `fx.ts` (shimmer glints); `diorama/Folk.tsx` (one instanced crowd, folk turn to face the disciple; glints on perceived-suspicious subjects only); `Labels` show a doing line on hover and a pixel ear with a ripple where an eavesdrop is open |
| UI | `sect/` `NpcCard` (talk, eavesdrop, a look at a rival's weapon, trade, appraisal, treatment, accusation), `TradeModal` (Buy with a look per ware, Sell, Appraise with the told verdict), `ActivityPicker` (chores of the zone, formal spars, expeditions, a stakeout at sabotage sites), `ExpeditionTracker` (path, Press on, Turn back), `RivalLedger` (the merit board as it appears and the traces found or sensed), `SectOverlay` (routes events to panels), `panelStore`; `bridge/world.ts` (folk and shimmer from the perceived view); E or a click on a folk tag opens their card; debug hook `sect()` |
| Audio | `score/cues.ts` cues for trades, looks (by perceived verdict), eavesdrops, found traces, accusations, exposures, rumors and clues |
| Tools | `tools/balance.ts` + `tools/lib/balance.ts` (passive and contender scenarios, cutoff, expulsions, acts by method and actor, targeting share; exits 1 off band) |
| Tests | `core/scrutiny/check` (bands, rolls, odds, appraisals, the five appraisers), `core/scrutiny/firewall.property` (1,000 seeds of `helpers/explorer.ts`), `core/rivals/rivals` (targeting, the 3-day bribe, the +20 stakeout, exposure, accusation), `core/world/merchants` (hours, flaw rates, restock, prices, no stacking), `sim/rivals.balance` (§5.5 bands), `data/zones` (eight legal, reachable maps), the static scan's M5 bans; `tests/e2e/sect.spec.ts` |

![The eight zones of the sect, with their folk at their posts](./media/m5/zones.jpg)

![The sect folk and the five rivals, and the sect props](./media/m5/folk-and-props.png)

**M5 notes:**
- Gate results at close: `npm run verify` green (69 Vitest files, 726 tests; both typechecks; 20 doc mirrors in sync); `npm run test:e2e` 38/38.
- Rival bands (`node tools/balance.ts`, docs/03 §5.5):
  - passive, 1,000 seeds: 3rd-seat cutoff median 1,294 (p10 1,203, p90 1,387), 99.6 % of seeds in 1,100–1,500;
    a rival is expelled in 24.2 % of seeds (Zhao 8.8 %, Mo 6.3 %, Hua 5.1 %, Gu 3.3 %, Lan 2.3 %, Ren never); 24.6 covert acts a month, 0.65 caught by the sect.
  - contender, 300 seeds (the disciple keeps one merit above the 2nd seat from slot 28): cutoff median 1,287,
    99.3 % in band, 31.7 % expelled; at least one sabotage aimed at the disciple in 100 % of the 300 seeds
    where they stood in the projected top 4.
  - `tests/sim/rivals.balance.test.ts` asserts the bands (median 1,200–1,400, ≥ 80 % in band, expelled 15–30 %, no
    rival above 40 %, ≥ 90 % targeted) and that all five saboteurs and all seven methods act.
- Perception Firewall:
  - the static scan now also bans raw `traces`, `bribes`, `merchants` stock, `world.sabotage` and rival internals
    (`paranoia`, `sabotages`, `exposures`, `lastAction`) in ui, engine and audio;
  - the property test plays 102,421 commands over 1,000 seeds (3,531 purchases, 324 of them flawed,
    6,962 appraisals of which 135 by a bought appraiser, 8,505 eavesdrops, 1,129 accusations) and
    checks every perceived view and event: no hidden key, verdicts are the told ones, only revealed tells, a sensed
    trace never names its actor. Planting a tell leak or an actor leak in perceive makes it fail.
- Budgets: the tour opens all eight zones at morning and at night: 30–55 draw calls and 10,291–12,563 triangles against budgets of 150 and 120,000 (busiest: the dormitories at night, five rivals asleep there, 55 calls). The e2e flow buys at the
  Black Market, takes a closer look, pays Auntie Rong, and checks the shown verdict against core with no flaw
  kind or tell in the page text.
- Golden replays were re-recorded once (the balance commit): rival weights tuned against the bands change every
  run's rival rolls.
- Deviations, kept deliberately:
  - The Contribution Hall prices in merit at `priceMult` 1.7 (a tier-1 pill: 12 stones, 20 merit). The Pill
    Pavilion counter is a fourth, official market, in stones.
  - Appraisers follow docs/06 §4.3 except Pill Master Ouyang, who also takes 20 stones (dearer than Auntie
    Rong's 15) until M6 dialogue makes favors earnable. Lame Feng judges the social domain: letters, seals and
    ledger pages, which arrive as M6 quest items. Until then he finds nothing on M5 goods.
  - Rival covert weights and the sect's `caught` chances (0.02–0.04) were tuned down from first drafts, which had
    76 % of seeds expelling a rival.
  - An upheld accusation grants its standing before the Whistleblower tag, whose ×0.5 applies to later
    Stewardry gains only.
  - Herb beds are ground decals: low billboards read as dark bars under the steep camera.
- Visual review: two passes over 2× captures of every zone (`sect.spec.ts` writes them to `artifacts/sect/`,
  git-ignored). Fixes: Rong's loupe, Feng's patch, Yan's collar, Gu's cap, Ren's scar, the ear glyph, the herb beds.
  Accepted: the Black Market is very dark at night; Ren Jiu's night post is inside the dormitory, under its roof.
- Not yet: dialogue choices (talk opens a tree; choices are M6); the Assessment itself (the slot-116 stub stays
  until M6); qiyu clues beyond the samples (M7).

### M6 — The cRPG Layer ✅
**Goal:** creation to Assessment, with dialogue and quests.
- Creation screens plus `createRun` validation. Dialogue runner, skill checks, quest state machines.
  Factions and endorsements.
- 6 origins (4 playable, 2 locked), 12 traits, 6 fate tags, 6 rival arcs, 4 origin quests.
- Day 30 Assessment: audit, Jade Steps, bracket, verdict (docs/06 §7).

**Gate:**
- A bot plays creation → Assessment on 1,000 seeds.
- Assessment golden scores.
- Every quest has a reachable success *and* failure (graph search over conditions).
- Every dialogue node is reachable.

**Delivered (M6 close):**

| Area | Artefacts |
|------|-----------|
| Core | `character/creation.ts` (validation with reasons, points left, unlock hints; moved from `run/`); `narrative/` `dialogue` (first matching entry, node effects, a once-per-slot passive look with a told whisper, `showIf`/`enableIf` with reasons, d21 checks with authored failures; modal while open), `quests` (forward-only stages, terminal locks, deadlines fail at slot end), `endorsements` (standing 60, lapse below it), `pacts`, `describe` (requirement and modifier text), `assessment` + `assessmentScore` + `assessmentHooks` (Dawn audit, the ascent with a Body Tempering final hold and the foundation reading, an eight-seed bracket of real summit duels and rival spars, the Night verdict); `rivals/testimony`; `scrutiny/perceiveNarrative` (perceived dialogue, journal, factions, Assessment); the M1 Assessment stub removed; Day 30 invariants; save schema v4 with migration; sabotage `until` may outlive the month in a save; `CORE_API_VERSION` 0.7.0 |
| Data | `origins.ts` (6: Fallen Apothecary, Disgraced Duelist, Desperate Beggar, Exiled Heir; Thunder-Struck Woodcutter and Pill-Poisoned Orphan sealed behind echoes), `traits.ts` (12, costs 2 to −2), `fateTags.ts` (6), `echoes.ts` (6), `factions.ts` (5, four ranks each), `questsOrigin.ts` (4) + `questsRival.ts` (6) + `questItems.ts`, `dialoguesHall.ts` + `dialoguesGutter.ts` + `dialoguesRivals.ts` (15 trees) + `narrativeKit.ts`, `assessment.ts`, `narrativeEncounters.ts` (six summit duels, the quest bouts); the ledger keeps only the Drowned Moon's M7 rewards (14 → 4) |
| Engine | `arena.jade_summit` (`assets/arenaSummit.ts`: a 24 × 20 stage, jade-tinted court, steps to the elders' dais with Examiner Yan, Elder Wen, Instructor Kuang and Steward Pang); `battle/Petals.tsx` (260 petals, one Points draw); arena `tints`, `drift`, `fogMult`, `saturation` and lantern `glow`; `ZONE_LIGHTING` warms the Black Market at night without a seventh light; Examiner Yan's TAPA sprite refined (brow, short beard, jade tablet) |
| UI | `creation/` (Origin → Spirit Root → Attributes → Traits → Echoes & Heirloom → Name & Seed → Confirm; live derived stats and starting standings; sealed silhouettes with their unlock hints; validation by step); `narrative/` `DialogueBox` (portrait from the speaker's sprite, title, whisper banner, odds badges such as `[Alchemy 57%]` hidden from the Tone-Deaf on social checks, reasons on closed choices, the last check's result, 1–9 / Esc / a leave line on final nodes), `JournalDrawer` (Quests with deadlines, Factions with standing bar, rank, perks and endorsement progress, Fate; J or the Journal button); `assessment/` (Dawn audit, Morning climb and reading, Afternoon bracket, Night verdict scroll over the Mountain Gate; Enter advances); the final hold retitled; quest and Fate toasts; "Enter the Sect" opens creation with no live run; debug hook `creation()` |
| Tools | `tools/lib/socialBot.ts` (conversations by odds floor, visits by schedule, Day 30 turns), `tools/lib/walk.ts` (BFS walks); `simCreation` varies origin, traits and attributes; summaries carry rank, score, talks, quests and summit duels |
| Tests | `core/character/creation`, `core/narrative/dialogue` (exact odds, authored failures, the Tone-Deaf), `core/narrative/assessment` (golden scores, the 1,580 reference, audit odds over 400 seeds, tie-breaks), `data/narrative` (every quest's success and failure reachable, every node reachable), Day 30 invariants, `engine/lighting`, the summit stage, a save round-trip at every slot of each golden replay; the three 1,000-seed fleets now run creation → 116 slots → the whole Assessment; `tests/e2e/crpg.spec.ts` |

![Creation: origin, attributes, traits, confirm](./media/m6/creation.jpg)

![Ouyang's odds and reasons, Auntie Rong's whisper and check, the faction drawer](./media/m6/dialogue-and-journal.jpg)

![Day 30: the Dawn audit, the climb, the bracket, the verdict scroll](./media/m6/assessment.jpg)

![A semi-final on the Jade Summit; the Black Market by lantern light](./media/m6/summit-and-market.jpg)

**M6 notes:**
- Gate results at close: `npm run verify` green (74 Vitest files, 787 tests; both typechecks; 20 doc mirrors in sync);
  `npm run test:e2e` 44/44 (`crpg.spec.ts` 6/6).
- The sweep: the random, greedy and cautious fleets each run 1,000 seeds from creation through the whole
  Assessment with zero invariant errors. Over 300 further seeds (`fleet-0000…0299`):
  - cautious: 75 % promoted, 25 % missed the cutoff; 9.6 conversations a run; 654 summit duels, 72 % won;
  - greedy: 53 % promoted, 37 % killed, 5 % crippled, 4 % missed the cutoff, 1 % expelled by the audit;
  - random: 57 % killed, 24 % crippled, 15 % missed the cutoff, 4 % abandoned, one promoted.
- Rival bands unchanged (`node tools/balance.ts`): passive cutoff median 1,294, 99.6 % in band; contender 98.7 %,
  targeted in 100 % of contending seeds.
- Golden replays were re-recorded twice: once when the bots learned to talk, walk and play Day 30, once when the
  dialogue checks were retuned. The pinned cautious run is promoted 1st of 7 (score 1,669).
- Draw budget: the summit duel draws 60 calls and 10,404 triangles; the Day 30 screens over the Mountain Gate
  draw 37; the Black Market at night draws 32 (budgets 150 and 120,000).
- Deviations, kept deliberately:
  - Dialogue check difficulties were lowered (22–38, from 30–55). At the first draft every check showed 0 %
    at creation, even an origin's own: Auntie Rong's "Jog her memory" was 0 % for the Fallen Apothecary.
    Now each origin's first quest check starts near even odds (48–57 %), and social checks against willpower
    stay hard until social perception is trained or Silver Tongue is taken.
  - Between duels the Assessment screens sit over the Mountain Gate (where the Jade Steps climb) with no
    one walking it. The summit itself is the duel stage.
  - The final hold can be abandoned like any session; it is then graded on what was done.
- Fixed on the way: a save from late in the month was refused on resume, because a sabotage's `until` (the slot
  it lapses) can fall past slot 119; the validator now accepts any non-negative slot there, as it did for bribes.
- Visual review: two passes over 2× captures (`crpg.spec.ts` writes them to `artifacts/crpg/`, git-ignored).
  Fixes: duplicated `[Alchemy]` tags in choice text; the dock and walk hint hidden while talking; the journal
  button under its own drawer; the faction hanzi column; "The month is young" on Day 29; an expelled rival
  read as below Layer 4 at Dawn; a leave line on final nodes; Examiner Yan's brow and beard; the summit's
  judges behind the turn-order bar; the jade tint, which read olive.
- Not yet: the Drowned Moon and the Inheritance Trial, Samsara's echo choice at run end (M7).

### M7 — Qiyu & Samsara ✅
**Goal:** the Drowned Moon and the Wheel.
- Clue sources, pool trigger, Inheritance Trial sim + UI, `arena.moon_pool`, the three rewards.
- `concludeRun`, echo triggers, burden, meta persistence, the Wheel screen. 12 echoes.

**Gate:**
- Trial pass/fail boundaries are exact.
- The trigger predicate is tested for every window edge.
- No-stat-bloat test passes.
- Meta history cap holds.
- A two-life Playwright flow: die → Wheel → new run shows the unlock.

**Delivered (M7 close):**

| Area | Artefacts |
|------|-----------|
| Core | `qiyu/` `trigger` (the pool at `obj.moon_drinking_pool`: Days 14–16, Night, clear or mist, the Qiyu dormant, the Lament or the Marginalia plus one more clue; found by stepping onto or examining the spot, and the Glimpse is earned on finding), `trial` (the Mirror of the Drowned Moon: a pure 60 Hz sim of 7 strokes, a 40-tick show, an 18-tick window, doubles from stroke 5; left and right swap, up and down stay; moonlight drains every tick and a mistake clouds it; graded S/A/F), `inheritance` (`commit_qiyu` spends the Night and pends the trial; `choose_inheritance` grants one of three gifts); `samsara/` `deeds` (hidden deeds recorded where they happen: a storm breakthrough, cinnabar, the Azure errata, a toxic or ambush death), `triggers` (all 12 echoes), `epitaph`, `conclude` (`concludeRun`, the only function that reads both a run and meta; idempotent by run id; history capped at 50); `createRun` carries at most 3 echoes, adds max(0, Σburden − 1) to Heart Demon, copies knowledge, prefilled lattice cells and remembered clues, and allows one heirloom of at most Low-Spirit; combat `outOfCombat`, relic `counterRiders` and `fleeBonus`; the Reflected Moon's resolution; the `learn_technique` effect; save schema v5 (`deeds`, `stats.sparsWon`) with migration; `devGrantClues`, `devSetWeather`; `CORE_API_VERSION` 0.8.0 |
| Data | `qiyu.ts` (the Drowned Moon and its five clues: Bai's lament, the Pavilion marginalia, the stele rubbing, the silver scale and Rong's ballad, each wired where it is found), `inheritance.ts` (the Drowned Moon Canon with Moon-Sinking Palm, Tide-Reversal Guard and Still Water Heart; the Moon-Drinking Scabbard; the Reflected Moon Counter), `heirlooms.ts` (Ren Jiu's Lucky Copper, Kuang's Practice Blade), `echoes.ts` (12: 7 unlocks, 5 memories with burdens), the echoes' knowledge and traits; the pending ledger is empty (4 → 0) |
| Engine | `diorama/moonPool.ts` (the pool at the ninth landing on active nights; the water shader's `uMoonPool` lays a mirrored moon disc in it); `arena.moon_pool` (`assets/arenaMoonPool.ts`: still water behind a flagstone lip, the giant drowned moon, its own establishing and command shots); `Water` redraws a frozen page when the uniform changes |
| UI | `qiyu/` `QiyuPrompt` ("Kneel at the pool ⧗"), `InheritanceTrialView` (an SVG pool with the moonlight bar, the reflection's strokes, the mirror hint, the ballad's preview and doubles), `InheritanceAltar` (three gifts; one is taken); `meta/` `WheelView` + `Constellation` (this life's epitaph and the echoes it woke, earlier lives, karma, and a 12-star constellation with silhouettes and hints), reached from the Title, the HUD at a life's end, the verdict scroll and the run panel; creation Step 5 (carry up to 3 echoes with a live Burden → Heart Demon readout; choose one heirloom); the store concludes a life once, saves meta and clears the run save; `?scene=wheel` and dev `?arena=`; debug hook `meta()`, `lastLife()`, dev `grantClues()` and `setWeather()`; an inline favicon |
| Tools | the `perfect` minigame player answers the trial; `run-sim --seeds` concludes every life into one profile and prints the echoes woken and the karma |
| Tests | `core/qiyu/` `trigger` (every window edge), `trial` (exact pass/fail boundaries, each clue bonus, the mirror rule), `rewards`; `core/samsara/` `triggers` (all 12), `bloat` (the No-Stat-Bloat Invariant), `conclude` (the history cap, idempotence, merges), `bridge` (only `concludeRun` reads both); the burden formula and the carry cap in `creation`; the store's conclusion; the ledger at 0; `engine/moonPool`; water above its own bed; `tests/e2e/samsara.spec.ts` |

![Night 15: the pool found; a double stroke; Flawless; the Inheritance Altar](./media/m7/pool-and-trial.jpg)

![The Wheel after the Glimpse and after the Inheritance; Life 2 on the Frost Root; carrying Moon Inheritor at creation](./media/m7/wheel-and-creation.jpg)

![arena.moon_pool at night: the establishing and command shots](./media/m7/arena-moon-pool.jpg)

**M7 notes:**
- Gate results at close: `npm run verify` green (82 Vitest files, 907 tests; both typechecks; 20 doc mirrors in
  sync); `npm run test:e2e` 47/47 (`samsara.spec.ts` 3/3).
- The sweep: the three 1,000-seed fleets still run creation through the Assessment with zero invariant errors.
  Over 300 seeds per bot (`run-sim --seeds 300`, `sim-0000…0299`), every life concluded into one profile:
  - cautious: 227 promoted, 73 missed the cutoff; woke Steps Remembered 300, Heaven-Struck 46, Ledger Sight 43,
    Cold Eyes 16; karma 43 virtuous, 16 ruthless;
  - greedy: 139 promoted, 130 killed, 17 missed, 11 crippled, 3 expelled; woke Cinnabar Memory 206, Ambush Scars 130,
    Cold Eyes 43, Heaven-Struck 34, Steps Remembered 28, Rat's Friend 18, Ledger Sight 10; karma 10, 102;
  - random: 175 killed, 77 crippled, 38 missed, 10 abandoned; woke Ambush Scars 115, Cold Eyes 6, Cinnabar Memory 2,
    Rat's Friend 1; karma 0, 7.
  - No bot hunts clues, so none finds the pool; the Drowned Moon is covered by the core tests and the e2e flow.
  - For M9: every cautious life reaches step 99 and wakes Steps Remembered. That is the docs/06 trigger as
    written, but it makes the memory near-free.
- Rival bands unchanged (`node tools/balance.ts`): passive cutoff median 1,294 (p10 1,203, p90 1,387), 99.6 % in
  band; contender median 1,292, 98.7 %, targeted in 100 % of contending seeds.
- Golden replays re-recorded once, with the same commands (750, 16 and 382): save schema v5 adds `deeds` and
  `stats.sparsWon` to the hashed state.
- Draw budget: the Mountain Gate with the pool at night draws about 50 calls and 12,551 triangles;
  `arena.moon_pool` draws 50 calls and 8,190 (budgets 150 and 120,000).
- Decisions, kept deliberately:
  - Tide-Reversal Guard answers only `qi`. Iron Deflect already counters `heavy`, and an art never answers a
    class its stance counters (docs/05 §4.3).
  - The Reflected Moon Counter never makes a counter. It turns an exposed read into mitigation and reflects half
    the blow, and each time it fires there is a 20 % chance of Heart Demon +1.
  - The trial pends as a tier-1 `cultivate` session, with 48 ticks of settling water between strokes.
  - The Lucky Copper adds +0.12 to flee, which a Low-Spirit relic scales to +15 %.
  - Old Sweeper Bai's lament comes from talking to him at Dawn; eavesdropping on him no longer gives it.
    Auntie Rong's overheard line is now the ballad; the silver scale is Lame Feng's to sell.
  - Deeds are hidden truth: the perceived state never shows them.
  - A replay capsule carries meta only once a life has turned (`totalRuns > 0`), so first-life capsules and the
    golden replays are unchanged.
  - Unlock echoes are recorded in `meta.echoes` as well as in the unlock lists.
  - `arena.moon_pool` has no encounter yet: the guardian is optional (docs/02 §4). Dev builds show it with
    `?scene=battle-test&enc=enc.spar_zhao&arena=arena.moon_pool&slot=59&shot=establishing`.
- Fixed on the way:
  - The arena pool's water was invisible. Its surface is the lowest bank's top − 0.15, and the pit at height 0
    counted as a bank, so the surface sat under the water tiles' own bed. The pool now lies behind a height-1
    lip, and a test holds every water surface above 0.
  - Frozen pages (`?freeze=1`) did not redraw when the moon uniform changed.
  - The arrow keys walked the diorama during the trial.
  - A favicon 404 logged a console error.
- Visual review: two passes over 2× captures (`samsara.spec.ts` writes them to `artifacts/samsara/`,
  git-ignored).
  - Pass 1: the prompt over its toast; the arrow-key leak; the preview's wording outside the answer phase; the
    drowned moon over the strokes; "Take this gift"; the current life's epitaph shown twice on the Wheel; serif
    type for the altar and prompt.
  - Pass 2: the constellation's legend and orbit contrast; karma colliding with the footer; the altar copy; the
    invisible arena pool; the frozen redraw.
- Not yet: the pool's guardian encounter; the Wheel's and the trial's sound (M8).

### M8 — Audio & Feel
**Goal:** the full code-only soundscape and game feel.
- All patches and SFX (docs/02 §10). Motif grammar, tension director, affliction layers, phantom tell.
- Feel polish, accessibility toggles, LUTs, Low/Medium/High presets.

**Gate:**
- Score grammar tests.
- The audio graph builds in Playwright (muted).
- Settings persist.
- Reduced-motion mode verified by screenshot.

**Delivered (M8 close):**

| Area | Artefacts |
|------|-----------|
| Core | `scrutiny/perceiveSound.ts` (`perceiveUncanny`: from Heart Demon 3, the shown telegraphs that ring wrong, as `{ actor, shown }`, and nothing else); `devSetAfflictions` (integers in range, Qi Deviation ≤ 3, vitals clamped); `CORE_API_VERSION` 0.9.0 |
| Audio | `score/` `motifCells` (8 two-bar cells per mode in a text notation with press bends, tremolo and rests) and `motifs` (weighted Markov chains; a phrase opens on an `open` cell and resolves on the tonic or fifth), `compose` (phrases, the dizi's answers, drums, drone, bells, the reversed guzheng), `tension` (perceived pressures, `arrange`, arena music, the trial and the Wheel), `afflictions` (the docs/02 §10.4 layers as a pure table); the cue tables grown (`battle`: the phantom tell and reduced-motion timing; `cues`: the breakthrough bells; `minigame`: the over-band hiss); `patches/` `dizi`, `drum`, `drone`, `foley` (bamboo click, scroll unfurl, footsteps per terrain, heartbeat, whisper), `reverb`, `dsp`, the guzheng tremolo, the clang, Qi-burst and ignition recipes, the cauldron crackle and blowout, the reversed-bowl tell; `engine.ts` (music, SFX and ambience buses with reverb sends, the toxicity low-pass, tinnitus, mute, a compressor; `graph()` and `nodes()`), `voices.ts` (the buffer bank), `scoreLoop.ts` (the look-ahead scheduler), `layers.ts`, `director.ts` |
| Engine | `postfx/lut.ts` (code-only 16³ LUTs: 8 zone and 5 arena moods, bent by the slot), `postfx/FeelOverlay.ts` (the setback split and ink veins, the flourish's burst and Qi rings; its own `EffectPass`), `postfx/PostFX.tsx` (moved: quality profile, the LUT lerp, the overlay, time dilation); `feel/flourish.ts`, `feel/stageFx.ts` (setback levels, flourish requests, and the dilated clock that water, weather, lights, petals and billboards read); `settings.ts` (quality profiles, feel scales); the stage director's hit-stop and vignette scales, the camera's shake scale, the shadow map and dpr per preset |
| UI | `settings/` (`settingsState`: shape, defaults, per-field validation, load and save under `bojs.settings.v1`; `settingsStore`: mirrors to the engine, to `<html>` data attributes and to the app's mute; `SettingsModal`: quality, three volumes, mute, shake, No Flashes, Reduced Motion, from the Title and the HUD); `audio.ts` (the sound bridge: scene, arrangement, layers, the battle context and its tell, footsteps, bamboo clicks and unfurls, volumes); `feel.ts` (perceived setbacks and breakthroughs to the stage); every mute control persists one setting; debug hook `audio.nodes()`, `audio.graph()`, `settings()`, dev `setAfflictions()` and `flourish()` |
| Tests | `tests/audio/score.test.ts` and the grown battle and cue tests; `tests/core/scrutiny/perceiveSound.test.ts`; `devSetAfflictions`; `tests/engine/lut.test.ts`, `tests/engine/feelSettings.test.ts`; `tests/ui/settings.test.ts`; the boundaries test (the tell's names only in `selectors.ts` and `ui/audio.ts`); `tests/e2e/audio-feel.spec.ts` |

![High vs Low in the Stone Ring, with native-pixel crops](./media/m8/quality-high-low.jpg)

![The Outer Courtyard clean, at Qi Deviation 3, at Heart Demon 5, and a Breakthrough Flourish](./media/m8/setback-and-flourish.jpg)

![The settings modal from the HUD; Reduced Motion and No Flashes on](./media/m8/settings-and-reduced-motion.jpg)

**M8 notes:**
- Gate results at close: `npm run verify` green (87 Vitest files, 964 tests; both typechecks; 20 doc mirrors in
  sync); `npm run test:e2e` 57 passed (4.7 min), the samsara spec also 9 of 9 over three repeats.
- The graph, muted, after the first gesture: 13 fixed nodes and 4 per sounding voice. The Title sounds at
  tension 0 (zhi, 60 bpm) on about 21 nodes. The courtyard on Day 1 is at tension 1 (72 bpm). With Qi Deviation
  3, Heart Demon 3 and Toxicity 70 it is at tension 2 (yu, 84 bpm), with the whisper loop, the 6 kHz low-pass
  and the tinnitus. `enc.boar_thicket` plays tension 3, `danger`, at 108 bpm.
- Draw budget, live at 1280×720: the Outer Courtyard 51 calls / 12,695 triangles on High and Low alike (the LUT
  and grain merge into the grade's pass); `arena.stone_ring` 53 / 8,132 on High and 42 / 8,121 on Low (no depth
  of field); `arena.forest_clearing` 47 / 8,216 and 36 / 8,205. Budgets: 150 and 120,000. A setback or a
  flourish adds one full-screen pass while it shows.
- Decisions, kept deliberately:
  - The LUT sits after AgX tone mapping (docs/02 §5 placed it before). It grades display values; before tone
    mapping the HDR values would clip in a 0–1 table.
  - The feel overlay has an `EffectPass` of its own. It is switched off while it has nothing to draw (the pass
    before it then renders to the screen), so ordinary frames cost what they did in M7.
  - Patches render once into buffers (cached per sample rate) rather than live node graphs. They are cheap to
    schedule, testable in Vitest and identical every time. The detune walk bends them through `playbackRate`.
  - Volumes are master, music and SFX. The ambience bus (heartbeat, whisper) follows SFX.
  - The phantom tell rings once per actor per batch, for its last declaration. It is quiet (gain 0.2), panned
    to the actor's side, and only ever reached through `perceiveUncanny`.
  - Reduced motion halves the battle cues' stops with the hit-stop, so the sound stays on the blow. It keeps the
    flourish's rings and bells but drops the slow second. No Flashes keeps the burst as a 25 % glow.
  - Settings have their own key, and a new life keeps them. `?mute=1` and `?freeze=1` mute a session without
    saving it, and the modal's Mute box shows the live mute.
- Fixed on the way:
  - `diorama/Water.tsx` pushed every water mesh into `window.__dbgW`, a leftover from M7.
  - The battle HUD's Sound button and the M key flipped mute without saving it.
  - Sound ignored dev patches (`startBattle`, `setAfflictions`) that change the run without an event. The
    bridge now syncs on any new run object.
  - `samsara.spec.ts` raced the pool's toast (3.6 s of wall time, shown on the keypress) against the step's
    redraws, which take 1.1–1.3 s each under SwiftShader at 2×. It failed 1 in 3 at M7's close and more often
    with M8's slower frame. It now checks the toast first, then the state.
- Known, not fixed (for M9): a frozen page's first frame draws the void beyond the diorama black, and every
  later frame draws it in the fog's colour. M7 does the same. The comparisons in `audio-feel.spec.ts` start
  from a redraw.
- Visual review: two passes over 2× captures (`audio-feel.spec.ts` writes them to `artifacts/m8/`,
  git-ignored).
  - Pass 1: the setback overlay tinted the whole frame, because its offset reads took the grade pass's
    ungraded input; it now has a pass of its own. The ink veins washed the void tan and read as a smear; they
    are now thin contour lines that only darken. The split's reach was trimmed. The shake slider read 100 %
    while Reduced Motion held it ("Off" now). The Mute box disagreed with a session's forced mute.
  - Pass 2: High vs Low, both setbacks, the flourish, the modal and Reduced Motion read as intended.

### M9 — Balance, Performance & Release Candidate
**Goal:** a 2–3 hour run that is fair, harsh and fast.
- 10,000-seed sweeps; tune the roots, realm curve, merit income and cutoff. Pacing telemetry from bot
  slot-time estimates.
- Perf: instancing audit, texture atlas, 60 fps on an integrated GPU. Bundle < 1.5 MB gzipped.
- Save migrations rehearsed (v1 → v2 fixture). Credits, title polish.

**Gate:**
- Balance bands green.
- Perf probe ≤ 150 calls / 120k tris.
- Bundle budget met.
- Zero pending references.
- A full manual playthrough log attached.

## 4. Dependency Graph

```
M0 ─▶ M1 ─┬─▶ M2 ─┐
          ├─▶ M3 ─┼─▶ M5 ─▶ M6 ─▶ M7 ─▶ M9
          └─▶ M4 ─┘                ▲
                  M2 ─▶ M8 ─────────┘
```

M2, M3 and M4 can proceed in parallel after M1. Separate Claude Code sessions or worktrees can take one
each, because they touch disjoint folders.

## 5. Risk Register

| # | Risk | Likelihood | Impact | Mitigation |
|---|------|-----------|--------|------------|
| R1 | HD-2D look reads as "cheap 3D" | M | H | M0 already proves tilt-shift + billboard shadows. Lock the camera and palette early (M2 screenshots reviewed before more zones). |
| R2 | Float drift breaks replays across browsers | L | H | Integer state; no transcendental Math in core (banned by test); LUTs; golden replays in CI. |
| R3 | Minigame replay diverges from what the player saw | M | H | The UI runs the *same* pure sim step-by-step; the core replays the same log. A Playwright test compares the UI's final state hash with the core's. |
| R4 | Perception Firewall leaks (UI reads truth) | M | H | Selectors are the only path; static scan; property tests; bots use perceived state only. |
| R5 | Rival sim dominates or is irrelevant | M | M | Balance bands with a 1,000-seed harness from M5; rival knobs are data. |
| R6 | Deception feels unfair ("gotcha") | M | H | Always 3 tiers of text; fair diegetic tells (fire poison, missing verse ambiguity); appraisers as a paid escape; late discovery gives an echo (learning carries over). |
| R7 | 2–3 h pacing overruns | M | M | Practiced Routine auto-resolve; bot slot-time estimates; minigame durations are params. |
| R8 | Scope creep from party combat | M | M | Party paths exist only as engine tests until post-MVP; no ally content in MVP. |
| R9 | Docs drift from code | H (unchecked) | M | Mirror blocks plus `docs:check` in `verify`; the README module index is tested. |
| R10 | WebGL unavailable in CI | L | M | SwiftShader flags; e2e checks are probe-based and tolerant; unit tests never need a GPU. |
| R11 | TypeScript 7 native-compiler regressions | L | M | Pin in the lockfile; `typecheck` runs both projects; fall back to TS 5.9 if a blocker appears (no TS 7-only syntax is used). |

## 6. Claude Code Session Playbook

**Start of session**
1. Read `CLAUDE.md`, then the module index (`docs/README.md`), then only the docs your task touches.
2. Run `npm run verify` to confirm a green baseline before changing anything.

**During**
- Work milestone-gate-first: write the gate's tests (failing), then the implementation.
- Keep files under ~400 lines and one registry per file. Data beats code branches.
- After a schema change, run `npm run docs:sync`.
- For visuals, start Vite and take Playwright screenshots (`deviceScaleFactor: 2` for humans), and
  attach them to the PR.

**End of session**
1. `npm run verify` and `npm run test:e2e`.
2. Update this roadmap's milestone status and the README status line.
3. Commit with a message naming the milestone and gate items covered.

## 7. Status

| Milestone | Status |
|-----------|--------|
| M0 Scaffold & Contracts | ✅ complete |
| M1 Headless Run Skeleton | ✅ complete |
| M2 Diorama Slice | ✅ complete |
| M3 Combat | ✅ complete |
| M4 Minigames & Setbacks | ✅ complete |
| M5 The Living Sect | ✅ complete |
| M6 The cRPG Layer | ✅ complete |
| M7 Qiyu & Samsara | ✅ complete |
| M8 Audio & Feel | ✅ complete |
| M9 Balance, Performance & Release Candidate | ⏭ next |
