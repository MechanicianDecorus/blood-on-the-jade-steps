# Blood on the Jade Steps — Design Suite

> **玉阶染血** · *An HD-2D xianxia cultivation cRPG with turn-based stance-countering combat.*
> Thirty days. Three seats. Every pill a possible poison.

This folder is the implementation-ready **Game & Technical Design Document (GDD/TDD)**. It is split into
modules so that a coding session — human or Claude Code — loads only the spec it needs. The **Module Index**
(§5) says which file to open for which task.

---

## 1. Title Vision

You are a newly admitted Outer disciple of the **Clear Void Sect (清虚宗)**. At the top of the mountain, past
ninety-nine jade steps, lies the Inner Sect: real teachers, real resources, a real future. In **thirty days**
the Inner Sect Promotion Assessment chooses **three** disciples from your cohort. Everyone else stays on the
lower slopes sweeping courtyards, or goes home.

Your six rivals know this too. Stewards sell merit. Alchemists hoard recipes. The black market sells manuals
with one verse quietly inverted, so that the buyer's meridians tear on the night before the Assessment. Sparring
blades come with needles in the hilt wrap.

You will cultivate through five hands-on minigames. You will fight in turn-based duels where reading the
enemy's telegraph and shifting into the right stance turns a killing blow into a riposte. You will learn whom
to trust by *looking closely*: your Alchemy, Scripture, Martial and Social skills decide what you are allowed
to see. Some nights you may find a pool under the old steps where the moon drinks, if you have put the clues
together and are standing there on the right night.

When you die, cripple yourself, get expelled or simply fall short, the cycle turns. Your next life keeps
**knowledge, not power**: Dao Echoes that unlock new origins, mutated roots and remembered tells, never a
flat stat bonus.

**Target experience:** one complete run is **2–3 hours** across a 30-day lunar calendar of 4 Action Slots per
day. It should be dense, tense and readable, with high replay value from builds, origins and Samsara knowledge.

## 2. Design Pillars

| # | Pillar | What it means in practice | Primary docs |
|---|--------|---------------------------|--------------|
| P1 | **The Countdown Is the Antagonist** | 116 committable slots before Day 30. Every system spends or saves slots. Rivals progress whether you watch or not. | 03, 06 |
| P2 | **Trust Is a Skill Check** | Hidden flaws in pills, manuals, blades, ledgers and dialogue. Character skill decides what the UI may show (Perception Firewall). | 04, 06, 01 |
| P3 | **Cultivation You Perform** | Five repeatable minigames (3 timing, 2 puzzle). Greed pays and then it hurts: Qi Deviation, meridian fractures, toxicity, Heart Demons. | 04 |
| P4 | **Read the Telegraph, Choose the Stance** | Enemies declare intents. Four stances map to four telegraph classes. Counters trigger slotted Counter-Arts and hit-stop. Injuries warp the matrix. | 05 |
| P5 | **Builds From Three Axes** | Manuals → stance loadouts; Spirit Root & Wu Xing → affinity and alchemy; graded gear, relics, talismans, battle pills. | 05, 06 |
| P6 | **Samsara Remembers Knowledge** | Run ends feed a meta profile of unlocks and *memories*. Horizontal replayability only. | 06 |
| P7 | **A Diorama You Could Hold** | Compact, dense HD-2D Outer Sect: pixel sprites in a 3D terraced diorama, tilt-shift, bloom, lantern light, procedural audio. | 02, 03 |

## 3. Engineering Pillars (Claude-Code-first)

1. **Headless deterministic core.** Calendar, rivals, builds, scrutiny, minigame scoring, combat and
   persistence are pure TypeScript under `src/core`, with no DOM, Three.js, React or Web Audio. They are
   tested by Vitest in Node. This is enforced by a DOM-free `tsconfig.core.json` and `tests/architecture`.
2. **Seeded everything.** xoshiro128** with **named, independent streams** (`weather`, `rivals`, `combat`…).
   The same seed and the same commands always produce the same run.
3. **Schema-driven content.** Every origin, root, manual, telegraph, item, flaw, NPC schedule and dialogue
   is a typed registry entry. Docs **mirror** the schema files verbatim, and a test fails on drift.
4. **Text-first assets.** Pixel sprites are authored as text grids (TAPA), zones as ASCII height maps, and
   music and SFX as synthesis code. An agent can author, diff and review all of it.
5. **Inspectable runtime.** `window.__BOJS__` exposes state and readiness to Playwright, and URL parameters
   (`?seed=&scene=&freeze=1`) make every scene reproducible headlessly.

## 4. Cross-System Dependency Map

```mermaid
graph LR
  subgraph Meta
    SAM[Samsara / Meta State]
  end
  subgraph Run Setup
    CRE[Character Creation]
  end
  subgraph Time
    CAL[Calendar & Weather]
  end
  subgraph Sim
    BLD[Build Calculator<br/>modifiers]
    SCR[Scrutiny & Checks]
    MG[5 Cultivation Minigames]
    SET[Setbacks]
    CMB[Combat Engine]
    RIV[Rival Simulation]
    ECO[Economy<br/>Merit / Stones / Favors]
    NPC[NPC Schedules & Dialogue]
    QST[Quests & Factions]
    QIY[Qiyu & Inheritance Trial]
    ASM[Day-30 Assessment]
  end
  subgraph Presentation
    REN[HD-2D Renderer]
    AUD[Procedural Audio]
    UI[React UI]
  end

  SAM -->|unlocks, carried memories| CRE
  CRE -->|origin, root, traits, attributes| BLD
  CAL -->|slot, moon, weather| MG
  CAL --> RIV
  CAL --> NPC
  CAL -->|window| QIY
  BLD --> CMB
  BLD --> MG
  BLD --> SCR
  SCR -->|reveal / deceive| ECO
  SCR --> MG
  SCR --> QST
  MG -->|grades| SET
  MG -->|cultivation, pills, mastery| BLD
  SET -->|injury rules| CMB
  SET -->|modifiers| MG
  CMB -->|loot, merit, injuries| ECO
  CMB --> SET
  RIV -->|sabotage traces| SCR
  RIV -->|merit race| ASM
  ECO -->|merit balance| ASM
  NPC --> QST
  QST -->|fate tags| SAM
  QIY -->|inheritance| BLD
  QIY -->|echo| SAM
  ASM -->|run end| SAM
  Sim -. DomainEvents .-> REN
  Sim -. DomainEvents .-> AUD
  UI -->|GameCommands| Sim
```

**Text form (for grep and diff):**

| System | Reads from | Writes to | Doc |
|--------|------------|-----------|-----|
| Calendar & Weather | seed (`weather` stream) | slot, day weather, moon → everyone | 03 §1–2 |
| Character Creation | Meta unlocks, carried echoes | CharacterState, inventory, standing | 06 §2 |
| Build Calculator | traits, root, gear, manuals, fate tags, afflictions | derived stats, minigame params, scrutiny totals | 05 §7, 06 §3 |
| Scrutiny & Checks | skills, attributes, knowledge, `scrutiny` stream | Perceived views, clues, quest stages | 06 §4 |
| Minigames (×5) | params × modifiers, `minigame` stream, input log | cultivation, tempering, pills, mastery, setbacks | 04 §2–5 |
| Setbacks | minigames, combat, flaws, quests | modifiers, combat rules, run end | 04 §6 |
| Combat | build, afflictions, encounter, `combat` stream | HP, loot, merit, injuries, counters stat | 05 |
| Rival Simulation | calendar, `rivals` stream | rival merit/layer, traces, rumors, sabotage | 03 §5 |
| Economy | merchants, hall, appraisers | stones, merit ledger, favors | 03 §4 |
| NPCs, Dialogue, Quests, Factions | schedules, conditions | effects (the only mutation path) | 03 §6, 06 §5–6 |
| Qiyu | calendar window, location, clues | inheritance, echoes | 04 §8 |
| Assessment | merit, layer, duels, endorsements, audits | promotion / run end | 06 §7 |
| Samsara | run end record | Meta unlocks, knowledge, history | 06 §8 |
| Renderer / Audio / UI | DomainEvents + perceived selectors | pixels, sound, GameCommands | 02, 01 §4 |

## 5. Module Index

| File | Contents | Load it when you are… |
|------|----------|------------------------|
| [01-architecture-and-stack.md](./01-architecture-and-stack.md) | Stack, repo layout, layer rules, State Bridge, Run vs Meta persistence, determinism, testing strategy, Claude Code workflow | starting any session; adding a system; touching saves, store or tests |
| [02-hd2d-rendering-and-audio.md](./02-hd2d-rendering-and-audio.md) | Diorama builder, sprites (TAPA), lighting, water, post stack, battle arena and transitions, game feel, Web Audio synthesis and score | working in `src/engine`, `src/audio`, or on visual/audio checks |
| [03-calendar-economy-and-world.md](./03-calendar-economy-and-world.md) | 30-day lunar loop, weather, slot pipeline, free roam vs slots, activities, economy, rival sim, Outer Sect map, schedules, expeditions | calendar, rivals, zones, NPCs, merchants, pacing |
| [04-cultivation-minigames-and-setbacks.md](./04-cultivation-minigames-and-setbacks.md) | Realms, gain formula, minigame framework and the 5 minigames, breakthroughs, setbacks, cultivation traps, the Drowned Moon Qiyu and Inheritance Trial | any minigame, affliction, pill or the Qiyu |
| [05-combat-stances-and-builds.md](./05-combat-stances-and-builds.md) | Party-ready battle model, timeline, telegraphs, stances and the counter matrix, formulas, enemies, injuries in combat, the build trifecta | combat core, enemies, manuals, gear |
| [06-crpg-creation-factions-and-samsara.md](./06-crpg-creation-factions-and-samsara.md) | Creation, origins, traits, fate tags, scrutiny and social checks, factions, NPCs, quests, dialogue, Day-30 Assessment, reincarnation | creation UI, checks, narrative, Assessment, meta |
| [07-data-schemas.md](./07-data-schemas.md) | Verbatim mirrors of every schema file and the sample registries | writing or validating any content or state |
| [08-implementation-roadmap.md](./08-implementation-roadmap.md) | Milestones M0–M9, verification gates, risk register, session playbook | planning work, finishing a milestone |

## 6. Conventions

- **IDs** are namespaced snake_case strings typed by template literals: `origin.fallen_apothecary`,
  `tech.iron_brace_riposte`, `npc.steward_pang`. Enums are closed `as const` tuples (`STANCES`, `WEATHERS`…).
- **Numbers in docs are initial tuning values.** The canonical value lives in code (`src/core/constants.ts`,
  `src/data/*`). Tests pin the numbers that docs quote (e.g. 116 playable slots, cumulative realm thresholds).
  When you change one, grep the docs.
- **Source of truth:** `src/core/schema/*.ts` defines shapes, and docs/07 mirrors them through
  `<!-- mirror: path -->` blocks. Run `npm run docs:sync` after editing a schema, and `npm run verify`
  before finishing.
- **Terminology:** *slot* = Action Slot (Dawn/Morning/Afternoon/Night); *layer* = Qi Condensation layer;
  *telegraph* = a declared enemy intent; *counter* = matrix outcome that fires a Counter-Art; *echo* = Dao Echo
  (meta unlock/memory); *flaw* = hidden trap on an item, ledger or blade.

## 7. Glossary

| Term | Hanzi | Pinyin | Meaning in this game |
|------|-------|--------|----------------------|
| Qi Condensation | 练气 | liànqì | First realm; layers I–IX. Assessment requires IV. |
| Spirit Root | 灵根 | línggēn | Elemental aptitude. Single, dual, tri, mottled or variant. |
| Wu Xing | 五行 | wǔxíng | Five Phases: Wood, Fire, Earth, Metal, Water; generating and overcoming cycles. |
| Qi Deviation | 走火入魔 | zǒuhuǒ rùmó | Qi running backwards; stages 1–4, the fourth cripples. |
| Heart Demon | 心魔 | xīnmó | Inner corruption; at 3+ stacks you see phantom telegraphs. |
| Pill Toxicity | 丹毒 | dāndú | Residual poison from pills; caps max Qi. |
| Fortuitous Encounter | 奇遇 | qíyù | Hidden, time-and-place-gated event leading to an inheritance. |
| Inheritance | 传承 | chuánchéng | Legacy art or relic of a dead master. |
| Merit | 贡献点 | gòngxiàn diǎn | Sect contribution points. Currency *and* promotion score. |
| Spirit Stones | 灵石 | língshí | Money for the black market and services. |
| Samsara | 轮回 | lúnhuí | The reincarnation meta-loop. |
| Dao Echo | 道痕 | dàohén | Persistent unlock or memory earned at a run's end. |

## 8. Status

- **Milestone 0: scaffold & contracts.** Complete. See docs/08 §2 for what exists, and run `npm run verify`.
- **Milestone 1: headless run skeleton.** Complete. A full 116-slot month runs headlessly
  (`node tools/run-sim.ts --seed jade-0001 --bot cautious`), three bots pass 1,000 seeds each, three golden
  replays are pinned, saves round-trip, and the browser exposes `__BOJS__.state()` / `dispatch()` /
  `capsule()`. See docs/08 §3 M1 for what was delivered and the stubs later milestones replace.
- **Milestone 2: diorama slice.** Complete. `npm run dev`, then "Enter the Sect": walk the Bamboo
  Dormitories and the Outer Courtyard in HD-2D (WASD/arrows, E/Space to examine, Rest ⧗ to advance the
  slot) through four lighting presets and five weathers, with a guzheng and singing-bowl score. Both zones
  draw about 50 calls and 13k triangles. See docs/08 §3 M2 for what was delivered and its screenshots.
- **Milestone 3: combat.** Complete. The stance-and-telegraph battle runs end to end: a pure, party-ready
  core (timeline, counter matrix, Counter-Arts, statuses, phantoms), six enemies in eight encounters, and an
  HD-2D battle stage in three arenas with camera shots, intent banners, hit-stop, sparks, shake and battle
  sound. Try `npm run dev` with `?scene=battle-test&enc=enc.spar_zhao`. See docs/08 §3 M3 for what was
  delivered and its screenshots.
- **Milestone 4: minigames and setbacks.** Complete. The five daily minigames run as pure sims that core
  replays from the session seed: breathing, martial forms, the cauldron, the meridian circuit and the
  scripture lattice. The Practiced Routine auto-resolves at C. The full setback model is in: Qi
  Deviation, meridian damage with limb rules, toxicity, impure foundation, Heart Demon with its
  Tribulation, and injury, with rest, pills, treatment and meditation cures. Try `npm run dev` with
  `?scene=minigame:pill_refining&tier=2`. See docs/08 §3 M4 for what was delivered and its screenshots.
- **Milestone 5: the living sect.** Complete. All eight zones are walkable, and the sect's folk keep their
  posts slot by slot, with a doing line on hover and an ear where talk can be overheard. Six rivals cultivate,
  spar, scheme and sabotage headlessly (seven methods, each leaving a trace), within the docs/03 §5.5 bands over
  1,000 seeds. Four markets restock at Dawn, and the Black Market's goods are often flawed. A look, an appraiser
  (five, one of them bribable), a stakeout or an accusation is how the truth comes out, and the Perception
  Firewall holds over 1,000 seeds of exploring. Try `npm run dev` with `?scene=diorama&zone=zone.black_market&slot=3`.
  See docs/08 §3 M5 for what was delivered and its screenshots.
- **Milestone 6: the cRPG layer.** Complete. "Enter the Sect" opens creation: four origins (two more sealed
  behind echoes), a spirit root, attributes, twelve traits, echoes and a seed, with live derived stats. Fifteen
  dialogue trees carry odds badges, whispers and reasons on closed choices; ten quests, five factions and six
  Fate Tags fill the Journal (J). Day 30 runs the whole Assessment: the Dawn audit, the Jade Steps with a final
  hold, a bracket of real duels on the Jade Summit, and the Night verdict. Try `npm run dev` with `?seed=jade-0001`,
  or `?scene=battle-test&enc=enc.summit_lan` for the summit. See docs/08 §3 M6 for what was delivered and
  its screenshots.
- **Milestone 7: Qiyu and Samsara.** Complete. Five clues across five systems point to the Moon-Drinking Pool at
  the ninth landing. On a clear or misty night of Days 14–16 the drowned moon lies in it, and kneeling there opens
  the Inheritance Trial: seven strokes answered as their mirror image, for one of three gifts at the Altar. When a
  life ends, the Wheel turns: an epitaph, karma, and twelve echoes that unlock origins, roots, traits and
  heirlooms or carry memories at a price in Heart Demon. Echoes never carry stats. Try `npm run dev` with
  `?seed=jade-0001`, or `?scene=wheel` for the Wheel. See docs/08 §3 M7 for what was delivered and its screenshots.
- **Milestone 8: audio and feel.** Complete. The score is composed live from motif cells in the slot's mode and
  follows a tension director: a sparse guzheng at ease, the dizi and drums as the Assessment nears, a battle
  ostinato at 108 bpm. Every instrument and effect is synthesised in code: dizi, bells, drums, drone, the
  catalogue of clangs, crackles, clicks and footsteps. Afflictions are heard: a heartbeat, a detuned score,
  whispers, a muffled ringing world. From Heart Demon 3, a phantom intent rings a faint reversed bell that true
  intents lack. Code-generated 3D LUTs grade each zone. The setback overlay, the Breakthrough Flourish and the
  settings complete it: Low/Medium/High, volumes, screen shake, No Flashes and Reduced Motion, saved on the
  device. Try `npm run dev`, click once for sound, and open Settings from the Title or the HUD. See docs/08 §3
  M8 for what was delivered and its screenshots.
- Next: **M9: Balance, Performance & Release Candidate.**
