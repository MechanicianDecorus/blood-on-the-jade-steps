# CLAUDE.md — Blood on the Jade Steps (玉阶染血)

A 2.5D HD-2D xianxia cultivation cRPG with stance-and-telegraph turn-based combat. It is built to be
developed by Claude Code: pure headless core, text-authored data, CLI tests, probe-based browser checks.

## Read first

1. `docs/README.md`: vision, dependency map and **module index**. Load only the docs your task needs.
2. `docs/01-architecture-and-stack.md`: layers, State Bridge, persistence and testing. Read it for any
   code change.
3. `docs/08-implementation-roadmap.md`: the current milestone and its **verification gate**.

## Commands

| Command | Use |
|---------|-----|
| `npm run verify` | **the gate for every change**: typecheck (both projects) + Vitest + doc-mirror check |
| `npm run typecheck` | `tsc --noEmit` (whole project) and `tsc --noEmit -p tsconfig.core.json` (core without DOM) |
| `npm test` | Vitest, Node environment, everything under `tests/` except `tests/e2e` |
| `npm run test:e2e` | Playwright (auto-starts Vite on :5179; uses `/opt/pw-browsers/chromium` if present) |
| `npm run docs:sync` | regenerate the schema mirror blocks in `docs/07` after editing `src/core/schema/*` or `src/data/*` |
| `node tools/run-sim.ts --seed <s> --bot cautious\|greedy\|random` | simulate a whole month headlessly; `--record <file>` writes a golden replay, `--replay <file>` checks one, `--load <save.json>` finishes a save |
| `npm run dev` | Vite dev server. `?seed=<s>` picks the seed; `?freeze=1` makes rendering deterministic; `?scene=diorama&zone=<id>&at=x,y&slot=<n>&weather=<w>` opens a diorama shot; `?scene=battle-test&enc=<id>&shot=<shot>` opens a battle |
| `node tools/balance.ts [--scenario passive\|contender] [--seeds <n>]` | the rival balance harness: 3rd-seat cutoff, expulsions, covert acts and targeting against the docs/03 §5.5 bands (exits 1 off band) |
| `node tools/render-sprite.ts [--sprite <id>] [--lineup] [--terrain]` | zoomed PNG sheets of the procedural sprites (or terrain tiles) in `artifacts/sprites/` for visual review |

## Hard rules (tests enforce most of them)

- **Layers:** `src/core` imports only core. `src/data` imports core and data. `engine` and `audio`
  import core (read-only) plus their own layer. `ui` may import everything. See
  `tests/architecture/boundaries.test.ts` for the package allowlists.
- **Determinism in core and data:**
  - No `Math.random`, `Date`, `performance.now`, timers, DOM or IO.
  - No transcendental `Math.*` (`sin`, `pow`, `exp`, `log`…).
  - All randomness goes through `Rng` and the named streams in `run.rng` (`withStream`).
  - Presentation randomness uses separate generators and never touches `run.rng`.
- **One mutation path:** content changes a run only through `Effect`s (`core/rules/effects.ts`).
  `reduce(run, cmd, content)` is pure and never throws on player input.
- **Perception Firewall:** UI, engine and audio read hidden truth (`flaws`, `DeclaredIntent.intent`,
  `falsifiedMerit`, appraisal `outcome`) **only** through `core/scrutiny/perceive.ts` selectors.
- **Run and Meta never mix:** `RunSaveState` never reads `ReincarnationMetaState` after `createRun`.
  Samsara grants options and knowledge, **never stats** (docs/06 §8.3).
- **Schemas are mirrored:** edit `src/core/schema/*.ts`, run `npm run docs:sync`, and commit both.
- **The pending-reference ledger** (`tests/data/pending.ts` `PENDING_REFERENCES`) only shrinks. Define
  the content and remove the id; never add ids silently. `core/content/validate.ts` checks the whole
  ContentDB against it.
- TypeScript: `strict`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly` (no `enum` or `namespace`),
  `verbatimModuleSyntax` (use `import type`).

## Conventions

- Ids are namespaced strings (`item.*`, `npc.*`, `tech.*` …); enumerations are `as const` tuples.
- Every module starts with a header comment naming its spec section (`docs/0X §Y`).
- Prefer data tables to code branches. One registry per file. Files stay under ~400 lines.
- Tests pin **golden values** with literal seeds (`'jade-0001'`), not large snapshots.
- Browser checks use pixel *statistics* (`tests/e2e/boot.spec.ts`). Screenshots meant for humans use
  `deviceScaleFactor: 2`.
- Debug hook: `window.__BOJS__` (`ready()`, `seed()`, `previewSlot()`, and since M1 `state()` (perceived),
  `dispatch(cmd)`, `capsule()`, `events()`, `eventSeq()`, dev `newRun()` / `rawRun()`; since M2 `renderInfo()`,
  `scene()`, `audio()`, `projectTile()`, dev `teleport()` / `setSlot()`; since M3 `battle()`, `fighters()`, dev
  `startBattle()` / `battleShot()` / `hideFighters()`; since M5 `sect()` (folk, shimmer, open panel); since M8
  `audio.nodes()` / `audio.graph()`, `settings()`, dev `setAfflictions()` / `flourish()`; grows per docs/01 §4.3).
- Golden replays (`tests/fixtures/replays/*.json`) pin `stateHash(finalRun)`. A deliberate balance change
  re-records them in the same commit with a one-line reason.
