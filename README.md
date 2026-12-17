# Blood on the Jade Steps · 玉阶染血

> *Thirty days. Three seats. Every pill a possible poison.*

*Blood on the Jade Steps* is a 2.5D **HD-2D** xianxia cultivation sim and cRPG. You are an Outer Sect
disciple with one lunar month to earn one of three Inner Sect seats. You cultivate, refine pills, study
manuals that may be forged, and read your rivals' telegraphed blows in a stance-countering turn-based
battle system. When you fall, the Wheel of Samsara turns: you keep what you learned, never what you
gained.

## Status

**Milestone 0 (scaffold and contracts) is complete.** Typed schemas, deterministic PRNG, the counter
matrix and data registries, a TAPA pixel-art rasteriser, the HD-2D diorama preview, the full design
suite, and a green test gate are in place. Next is **M1: headless run skeleton**. See
[docs/08](docs/08-implementation-roadmap.md).

## Quick start

```bash
npm install
```

```bash
npm run verify
```

```bash
npm run dev
```

```bash
npm run test:e2e
```

Requires Node ≥ 22.12. Outside the Claude Code cloud image, run `npx playwright install chromium` once
before the e2e tests.

## Stack

TypeScript (strict) · Vite · React + Zustand · Three.js via React Three Fiber · pmndrs postprocessing ·
Web Audio (code-only) · Vitest · Playwright.

## Documentation

The design suite lives in [`docs/`](docs/README.md):

| Doc | Topic |
|-----|-------|
| [README](docs/README.md) | vision, pillars, dependency map, module index |
| [01](docs/01-architecture-and-stack.md) | architecture, State Bridge, persistence, testing |
| [02](docs/02-hd2d-rendering-and-audio.md) | HD-2D rendering, battle arenas, audio, game feel |
| [03](docs/03-calendar-economy-and-world.md) | 30-day calendar, economy, rival simulation, map |
| [04](docs/04-cultivation-minigames-and-setbacks.md) | realms, five minigames, setbacks, the Drowned Moon Qiyu |
| [05](docs/05-combat-stances-and-builds.md) | stances, telegraphs, formulas, builds |
| [06](docs/06-crpg-creation-factions-and-samsara.md) | creation, scrutiny, factions, Assessment, Samsara |
| [07](docs/07-data-schemas.md) | typed schemas and registries (mirrored from source, test-enforced) |
| [08](docs/08-implementation-roadmap.md) | milestones, gates, risks |

Working with Claude Code? Start at [`CLAUDE.md`](CLAUDE.md).
