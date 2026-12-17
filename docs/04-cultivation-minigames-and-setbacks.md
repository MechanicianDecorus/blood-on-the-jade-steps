# 04 — Cultivation, Minigames, Setbacks & the Fortuitous Encounter

> How power is gained, the five daily minigames, the harsh price of greed, and the hidden Inheritance
> of the Drowned Moon. Types: `RealmLayerDef`, `MinigameDef<K>`, `SetbackDef`, `QiyuDef` (docs/07 §7–8).

## 1. Realms

The run covers **Qi Condensation 炼气 Layers 1–9**. Every Outer disciple starts at Layer 1.
`foundation_establishment` exists in `REALMS` only as the off-screen goal of Inner disciples and the
epilogue of a promoted run.

| Layer | `progressToNext` | Cumulative to reach next | Bottleneck | hpBonus | qiBonus |
|-------|------------------|--------------------------|-----------|---------|---------|
| I | 100 | 100 | | 0 | 0 |
| II | 150 | 250 | | 10 | 8 |
| III | 220 | 470 | **yes** | 20 | 16 |
| IV | 300 | 770 | | 35 | 28 |
| V | 400 | 1,170 | | 50 | 40 |
| VI | 520 | 1,690 | **yes** | 65 | 52 |
| VII | 660 | 2,350 | | 85 | 68 |
| VIII | 820 | 3,170 | | 105 | 84 |
| IX | 1,000 | — | **yes** | 125 | 100 |

The integrity test pins these cumulative thresholds: **Layer IV at 470, VI at 1,170, VII at 1,690**.

- **Bottlenecks:** at a bottleneck layer, progress is capped at the threshold (`atBottleneck = true`). The
  layer can only be left through a breakthrough (§7).
- **Assessment floor:** `ASSESSMENT_MIN_LAYER = 4`. Candidates below Layer IV may watch, not compete
  (docs/06 §7).
- **Pacing target:** a balanced build reaching Layer V–VI by Day 29 is "competitive". VII+ is
  exceptional. A typical run commits about 45–55 of its 116 slots to cultivation.

## 2. The Five Minigames

| Kind | Hanzi | Family | Slot activity | Core verb | Signature risk |
|------|-------|--------|---------------|-----------|----------------|
| `qi_gathering` | 吐纳 | timing | `cultivate` | breathe with the vein's pulse | **Deep Draw** greed → Qi Deviation |
| `body_tempering` | 锻体 | timing | `sect_chore` (Martial Forms) | strike and hold on the beat | over-tension → injury, strained leg meridians |
| `pill_refining` | 炼丹 | timing | `refine_pill` | ride the heat curve, drop herbs | blowout; flawed herbs → toxic pills |
| `meridian_circulation` | 周天 | puzzle | `cultivate` (clear / breakthrough) | route Qi around the circuit | fragile channels → meridian damage; failed breakthrough |
| `scripture_study` | 悟道 | puzzle | `study_scripture` | deduce the manual's glyph lattice | doctored copies → corrupted techniques |

The bespoke **Inheritance Trial** (§8) is deliberately *not* one of these five. It exists once per run,
behind the Qiyu.

## 3. The Minigame Framework (`core/minigames/`, M4)

### 3.1 Pure sims, replayed by core

Every minigame is a pure module:

```ts
interface MinigameSim<K extends MinigameKind, S> {
  init(params: MinigameParamsByKind[K], seed: RngState, ctx: MinigameContext, mods: MinigameMods): S;
  step(state: S, inputs: readonly MinigameInput[]): S;     // exactly one tick (timing) or one move (puzzle)
  done(state: S): boolean;
  result(state: S, run: RunSaveState, content: ContentDB): MinigameResult;
}
```

- **Timing games** run at `TICKS_PER_SECOND = 60`. The UI accumulates real frame time, steps fixed ticks,
  and records `press`/`release` inputs with their tick.
- **Puzzle games** step per move (`route`, `place`, `clear`, `mark_tamper`, `hint`, `submit`).
- At the end, the UI dispatches `resolve_minigame` with the input log. Core **replays** the whole session
  from `run.pending.seed`, then applies `result.effects`. The UI never reports a score.
- Any pulse or wave shapes use the integer sine LUT, never `Math.sin` (docs/01 §3.3).

### 3.2 Score → grade

Each sim produces `score ∈ [0, 1]`. Grades come from `MinigameDef.grades` (MVP: **C 0.5 · B 0.7 · A 0.85 ·
S 0.95**; below C is F).

| Grade | Typical multiplier on the activity's yield |
|-------|--------------------------------------------|
| S | 1.5 (plus a perk: purity +2, or bonus mastery) |
| A | 1.25 |
| B | 1.0 |
| C | 0.6 |
| F | 0.15, and catastrophic outcomes possible |

### 3.3 Tiers

`MinigameDef.tiers` lists parameter sets for tiers 1–5. The **highest defined tier ≤ the requested tier**
is used, so content can define only 1, 3 and 5.

| Minigame | Requested tier |
|----------|----------------|
| Qi Gathering | 1 + ⌊(layer − 1) / 2⌋ (layers 1–2 → T1 … 9 → T5) |
| Body Tempering | 1 + temperingStage, max 5 |
| Pill Refining | `RecipeDef.tier` |
| Meridian Circulation | breakthrough: per §7. Clearing: count of targeted meridians, plus 1 if any is blocked |
| Scripture Study | manual tier (cracked/mortal 1, low 2, mid 3, peak 4); 5 for forbidden texts |

Modifiers of kind `minigame` (`timing_window`, `greed_tolerance`, `heat_stability`, `vessel_capacity`,
`hint_count`, `yield`) adjust the params after tier selection. Sources include traits, relics, stance
passives and afflictions; for example, Qi Deviation II shrinks `timing_window` × 0.85.

### 3.4 Practiced Routine (auto-resolve)

Once `stats.bestGrades[kind]` is at least `autoResolve.requiresBest` (**B**) at the current tier or
higher, the player may skip the minigame and take `autoResolve.yields` (**C**) instantly. This respects
2–3-hour pacing without letting idle play beat skilled play. An auto-resolve never produces a catastrophe
and never an S-perk.

## 4. Timing Minigames

### 4.1 Qi Gathering — Respiration 吐纳

A spirit-vein pulse swells and ebbs, as a ring around the meditating sprite. **Hold `breath` to inhale**
(the lung meter fills) and **release to exhale**. Breathe *with* the pulse.

| Param (T1 / T3 / T5) | Meaning |
|----------------------|---------|
| `durationTicks` 2400 / 2700 / 3000 | 40–50 s session |
| `pulsePeriodTicks` [180,220] / [140,200] / [100,180] | each pulse's period is drawn from the range |
| `pulseJitter` 0.05 / 0.12 / 0.2 | phase noise within a pulse |
| `harmonyBand` 14 / 10 / 7 ticks | max distance between a breath transition and the pulse crest/trough |
| `greedThreshold` 0.8 / 0.75 / 0.7 | lung fill above which you are **Deep Drawing** |
| `backlashLimit` 100 / 90 / 80 | backlash at which the session turns catastrophic |

**Scoring:** score = harmonious transitions ÷ pulse transitions. A transition (press or release) is
harmonious if it lands within `harmonyBand` ticks of the matching crest or trough.

**Deep Draw (greed):** inhaling while lung fill > `greedThreshold` doubles that tick's gain, but adds
backlash = 2 + 6 × (fill − threshold)/(1 − threshold) per tick. Harmonious exhales bleed backlash −8.
When backlash ≥ `backlashLimit`, the session ends **catastrophically**: Qi Deviation +1, or +2 on the full
moon (docs/03 §1.2), and grade F.

**Yield:** `progress = round(base[grade] × (1 + deepShare) × moon × dawn × weather × root × (1 − tox/200)
× Πmods)`, where `base = { S: 60, A: 48, B: 38, C: 28, F: 8 }` and deepShare ∈ [0, 1] is the fraction of
inhale ticks spent Deep Drawing. A greedy master can nearly double a slot's progress. A greedy novice
deviates.

### 4.2 Body Tempering — Martial Forms 锻体

A drill rhythm: prompt glyphs scroll toward a strike line at `bpm`. **Taps** require a press on the beat.
**Holds** require holding through the beat while countering a drifting tension needle with `left`/`right`.

| Param | Meaning |
|-------|---------|
| `beats` (24–48), `bpm` (80–120) | length and speed |
| `perfectWindowTicks` / `goodWindowTicks` | e.g. 4 / 9 at T1, 2 / 6 at T5 |
| `holdShare` | fraction of holds (0.2 → 0.45) |
| `tensionDriftPerTick` | random-walk speed of the needle during holds |
| `tensionLimit` | needle beyond ±limit = **muscle tear** |

**Score:** (perfect × 1 + good × 0.6) ÷ beats. A muscle tear ends the hold as a miss and adds injury +1.
A second tear in the same session strains a random leg meridian, and that compounds toward the evade lock
(docs/05 §6).

**Yield:** `temperingProgress += {S: 40, A: 32, B: 25, C: 15, F: 0}`. At 100 → `temperingStage + 1`
(max 5), which gives **max posture +5 per stage** (docs/05 §3.1). As a chore it also pays merit 15–25 ×
grade multiplier.

### 4.3 Pill Refining — The Cauldron 炼丹

A heat gauge (0–1000) drifts down by `heatDriftPerTick`. Each press of `bellows` adds `bellowsHeat`. The
recipe defines **phases** (`HeatPhase`), each with a target band and an optional herb **drop**. The player
presses `drop` once in that phase while heat is in band, within `dropWindowTicks` of the band being
entered.

| Event | Consequence |
|-------|-------------|
| tick out of band | dross += `drossPerOffBandTick` |
| drop outside the window or out of band | herb wasted; the pill's potency drops a tier |
| heat ≥ `blowoutHeat` | **blowout**, catastrophic: herbs lost, injury +1 (burns), shed repair 10 stones |
| session end | score = 1 − dross/maxDross, with missed drops weighted heavily |

**Output:** `outputQty` is scaled by grade. Pill quality is S → low_spirit, A/B → mortal, C → cracked
(docs/05 §7.3). Each pill's **toxicity per dose** is base × {S: 0.5, A: 0.75, B: 1, C: 1.5}.

**Flawed herbs** (docs/06 §4) pass their hidden flaw on to the pills unless detected:

| Herb flaw | Pill effect on consumption | In-cauldron tell (perception-gated) |
|-----------|---------------------------|-------------------------------------|
| `heavy_metal` | toxicity ×2 | ash-grey smoke at the drop (visible on *suspicion* or better) |
| `rotten_binder` | potency ×0.5; foundation purity −5 | the gauge "sticks" for 30 ticks after the drop |
| `fire_poison` | Qi Deviation +1 (50%) | heat spike of +80 on the drop, which is genuinely mechanical and readable by anyone |

`fire_poison` gives *any* attentive player a fair tell. The other two need scrutiny or knowledge (for
example `know.cinnabar_sheen`).

## 5. Puzzle Minigames

### 5.1 Meridian Circulation — The Small Heavenly Circuit 周天

A body diagram shows `nodes` acupoints along the meridians, with the dantian as start and end. The player
draws one closed route (`route` inputs) from the dantian through **every blockage** and back.

| Param | Meaning |
|-------|---------|
| `nodes` (10–22) | acupoints in the graph |
| `blockages` (1–5) | nodes that must be visited (blocked flow) |
| `moveLimit` | maximum route length |
| `fragileEdges` | channels that **crack** if traversed twice |
| `edgeCapacity` | times an ordinary edge may be used (1–2) |

- The generator (`meridian/generate.ts`) builds a solution cycle first from the minigame seed, then adds
  distractor edges. **Every puzzle is solvable**, which is property-tested over 10,000 seeds.
- Fractured meridians from `character.meridians` appear as **impassable** edges. Strained ones are
  fragile. Your injuries shape the puzzle.
- **Score:** valid route = 0.7 + 0.3 × (spare moves ÷ moveLimit). An invalid submit or running out of
  moves = F.
- Each fragile edge reused = strain on its meridian. Strained → blocked → fractured on repeats.

**Purposes:**
- `clear`: success moves each targeted meridian one step toward `open` (blocked → strained → open).
  Fractured meridians cannot be cleared here; they need treatment.
- `breakthrough`: §7.

### 5.2 Dao Comprehension — Scripture Study 悟道

Each manual's text is a **glyph lattice**: an N×N Latin square (`ScripturePuzzleSpec.size` 4–6) of Wu
Xing or Bagua glyphs, with `givens` pre-filled and **verse marks** between neighbouring cells. For Wu
Xing, 生 means the left/upper glyph *generates* the other and 克 means it *overcomes* it (docs/05 §3.4).
For Bagua, 对 marks opposed trigrams.

- Each puzzle has **one unique solution**. The generator plus solver is property-tested.
- `place`/`clear` glyphs. A wrong placement shows as a smudge and counts as a mistake. More than
  `mistakesAllowed` = F.
- `hint` reveals one cell, using up `hints`.
- **Score:** 1 − 0.15 × mistakes − 0.1 × hints used, floored at 0.
- **Mastery:** `masteryPerSolve × {S: 1.5, A: 1.25, B: 1, C: 0.6, F: 0}`. Techniques unlock at the
  manual's mastery thresholds.

**Doctored copies.** A copy carrying `inverted_meridian` or `tampered_line` has one row whose verse
marks were altered. The altered lattice **still has a unique solution**, a different one, so a low-skill
reader solves it happily. A `missing_verse` copy has one mark removed, so the lattice has **two
solutions**: a sharp player can notice the ambiguity.

| Scrutiny outcome (sim-side) → perceived verdict | What the player sees in the lattice |
|-------------------------------------------------|-------------------------------------|
| `deceived` → `appears_genuine` | nothing; a clean-looking text |
| `suspicion` → `suspicious` | "fresh ink" shimmer on the tampered row and one decoy row |
| `revealed` → `flawed` | the tampered row is outlined in vermilion |

The player may `mark_tamper(row)` before submitting.

- **Correct mark:** the row's true verse is restored, the flaw is revealed (scrutiny reveal + knowledge),
  and study proceeds clean.
- **Wrong mark:** counts as 2 mistakes.
- **Unmarked tampered submit:** the techniques unlocked from this study are learned **corrupted**
  (`learn_manual { corrupted: true }`). A corrupted technique has a `corruption.backlashChance`
  (e.g. 25%) of replacing its effects with `corruption.effects`: self-damage, delay, sometimes Qi
  Deviation.
- Corruption is cleansed by solving a **clean** copy of the same manual. Mastery is kept.

## 6. Setbacks — The Price of Greed

All setbacks are `SetbackDef`s with staged `modifiers` (out of combat) and `combat` rules (in battle). They
are applied only through `{ kind: 'setback' }` and cured only through `{ kind: 'cure' }` Effects.

### 6.1 Qi Deviation 走火入魔 (`qi_deviation`, 0–4, **fatal at 4**)

| Stage | Label | Out of combat | In combat |
|-------|-------|---------------|-----------|
| 1 | Restless Qi | cultivation ×0.9 | shifting **into Aggressive Strike** costs 4% max HP (backlash) |
| 2 | Inverted Flow | cultivation ×0.8; Qi Gathering timing window ×0.85 | backlash 8%; technique power ×0.9 |
| 3 | Burning Meridians | cultivation ×0.7 | backlash 15%; technique power ×0.85 |
| 4 | — | **run ends: `crippled`** | — |

- **Sources:** Deep Draw overflow, failed breakthroughs, fire-poison pills, corrupted technique backlash,
  a failed Inheritance Trial, and toxicity ≥ 90 when taking more pills.
- **Cures:**
  - Two consecutive `rest` slots: −1.
  - Heart-Protecting Pill: −1.
  - Physician Su: −1 for 20 stones.
  - Elder Wen: −2 for a favor, or 40 merit.
- **Natural decay:** none. Deviation never fades on its own.

### 6.2 Meridian Damage 经脉受损 (`meridian_damage`, per meridian)

Each of the 12 meridians is `open → strained → blocked → fractured`.

| Condition | Effect |
|-----------|--------|
| strained | fragile edge in Meridian Circulation |
| blocked | cultivation gain −5% each; becomes a required blockage when clearing |
| fractured | impassable in circulation; counts toward the limb rules below |

**Limb rules** (`MeridianRuleDef`):
- **≥ 2 fractured leg meridians** → Cloud Footwork's counters downgrade to mitigate. *The evade counter
  is locked.*
- **≥ 2 fractured arm meridians** → Iron Deflect's counters downgrade, and technique power ×0.9.

**Cures:** circulation `clear` (blocked → open). Fractured → blocked needs Physician Su (30 stones) or a
Meridian-Mending Pill.

### 6.3 Pill Toxicity 丹毒 (`pill_toxicity`, 0–100)

| Toxicity | Effect |
|----------|--------|
| any | max Qi × (1 − tox/200); cultivation × (1 − tox/200) |
| ≥ 60 | heat gauge noise in Pill Refining; tinnitus audio layer |
| ≥ 90 | each further pill: 50% Qi Deviation +1 |
| 100 | **Toxic Collapse**: injury +2, Qi Deviation +1, toxicity set to 80 |

**Decay:** −5 per day at Dawn. **Cures:** a Detoxifying Pill (−30) or Physician Su (−25, 15 stones).
The variant venom root halves all toxicity gain.

### 6.4 Impure Foundation 根基不稳 (`impure_foundation`; tracked as `foundationPurity`, 100 = flawless)

| Purity | Effect |
|--------|--------|
| < 60 | breakthrough tier +1 |
| < 30 | failed breakthroughs also strain a random meridian |
| at Assessment | Examiner Yan reads foundations: purity < 50 → −100 score; ≥ 90 → +50 (docs/06 §7) |

- **Sources:** rotten-binder pills (−5), grade-C breakthroughs (−10), cheap Qi pills (−2 each).
- **Cures:** almost none. A *Marrow-Cleansing Elixir* (expedition rarity) gives +20. The Drowned Moon
  Canon's passive gives +20 once.
- Pill-popping wins the month and can lose the Assessment.

### 6.5 Heart Demon 心魔 (`heart_demon`, 0–5)

| Stacks | Effect |
|--------|--------|
| 1 | whisper audio layer |
| 2 | Scripture Study hints −1 |
| ≥ 3 (`HEART_DEMON_PHANTOM_THRESHOLD`) | **phantom intents** in combat: 1/2/3 per battle at 3/4/5 stacks. One enemy telegraphs a *false* intent and executes a different one (docs/05 §5.3). |
| 5 | **Heart-Demon Tribulation** replaces the next breakthrough: a duel with your reflection. A loss = `crippled`. |

- **Sources:** betraying a pact, framing an innocent, killing a defeated foe, abandoning a quest-giver,
  learning that you were deceived (late discovery), and a failed Inheritance.
- New memory echoes add burden at run start (docs/06 §8.3).
- **Cures:**
  - Elder Wen's counsel: −1 for a favor.
  - Calm-Heart Incense (Pill Pavilion, 15 stones): −1, at most once per day.
  - A Willpower meditation at Dawn: `cultivate` with intent "still the heart", willpower check 50, −1 on
    success, forgoing progress.

### 6.6 Injury 伤 (`injury`, 0–3)

- −10% max HP per level.
- At ≥ 2, Body Tempering is unavailable.
- **Injury beyond 3 → `crippled`.**
- **Sources:** lost spars (+1), blowouts, muscle tears, ambushes and expedition hazards.
- **Cures:** `rest` (−1 while injury ≤ 1), Physician Su (−1, 10 stones), Bone-Knitting Pill (−1).

### 6.7 Losing the run

| Run end | Cause |
|---------|-------|
| `crippled` | Qi Deviation 4, injury overflow, Heart-Demon Tribulation lost |
| `killed` | HP 0 in a **lethal** battle (ambushes, expeditions, back-alley jobs). Formal spars are never lethal: defeat = injury +1, merit −10. |
| `expelled` | caught falsifying merit ≥ 100 at the audit, or caught in two crimes |

Every ending still yields Dao Echoes (docs/06 §8). Death is a chapter, not a waste.

## 7. Breakthroughs

At a bottleneck layer with progress full, the next `cultivate` becomes **Meridian Circulation**
(`purpose: 'breakthrough'`).

- **Tier** = clamp(1 + ⌊layer / 3⌋ + rootDelta + (purity < 60 ? 1 : 0) − pillDelta, 1, 5)
  - rootDelta: tri +1, mottled +2, others 0 (docs/06 §2.2)
  - pillDelta: Foundation Pill / Breakthrough Pill in the belt, −1
- **Success:** layer +1, progress 0, HP/Qi full, purity +2 on S. Breakthrough feel effects (docs/02 §11).
- **Failure:** Qi Deviation +1, progress −20% of threshold. If purity < 30, a meridian is also strained.
- Grade C success counts but costs purity −10 ("a rushed foundation").

## 8. The Fortuitous Encounter — Inheritance of the Drowned Moon 沉月传承

> Three hundred years ago a sword saint, betrayed by her own sect, drowned herself in the pool on the
> ninth landing of the Jade Steps with her sword-intent still burning. On a fat moon in a clear sky her
> reflection still practises.

### 8.1 Clues (`ClueDef`, all `memorable`)

| Clue | Source | How | Trial bonus |
|------|--------|-----|-------------|
| `clue.sweepers_lament` | Old Sweeper Bai, the Jade Steps, Dawn | attitude ≥ 10, *or* help him sweep (free, once) | — (points to the place) |
| `clue.pavilion_marginalia` | rotted manual, Scripture Pavilion | scrutiny, scriptural 45 | — (points to the place) |
| `clue.stele_rubbing` | shrine node, Misty Foothills | scripture_insight check 40 | **moonlight +600** |
| `clue.silver_scale` | Lame Feng (30 stones), or a Drowned Valley ruin | purchase / loot | **tolerance +1** |
| `clue.yue_ballad` | Auntie Rong humming at Night, Black Market | eavesdrop, social 50 | **preview +1** |

### 8.2 Trigger (right place, right time, right knowledge)

`obj.moon_drinking_pool` exists only when **all** of the following hold:
- Zone `zone.mountain_gate`, tiles (24,3)–(25,3) on the ninth landing.
- Window: **days 14–16** (waxing gibbous, full, waning gibbous), **Night**, weather **clear or mist**.
  The weather guarantee makes at least one valid night per seed (docs/03 §2.3).
- The player holds `sweepers_lament` **or** `pavilion_marginalia`, plus at least one other clue.

Being there grants `echo.drowned_moon_glimpse` (Samsara unlock: the **Ice variant root**) even if the
player declines the trial. Committing consumes the Night slot and sets `run.pending` to the
`inheritance_trial`.

### 8.3 The Mirror of the Drowned Moon (Inheritance Trial)

The saint's reflection writes a **sword-calligraphy stroke** on the water. Because it is a reflection, the
player must answer with the **mirror image**: left ↔ right swapped, up and down unchanged.

| Param (`InheritanceTrialParams`) | Value | With clues |
|----------------------------------|-------|-----------|
| `strokes` | 7 | — |
| `showTicksPerStroke` | 40 (0.67 s) | — |
| `inputWindowTicks` | **18 (0.3 s)** | — |
| `tolerance` (mistakes allowed) | **1** | +1 (silver scale) |
| `moonlightTicks` (total budget; clouds close in) | 2,400 | +600 (stele) |
| preview | 0 | +1: see the next stroke while answering (ballad) |

- Strokes are drawn from the `minigame` stream. Each is a direction (横 → right, 竖 → down, 撇 → left,
  提 → up). Strokes 5–7 are **double strokes** needing two inputs within the window.
- A miss, a wrong direction or an un-mirrored answer is a mistake. More than `tolerance` mistakes, or
  moonlight running out, means failure.
- No clue bonuses: about 1 mistake allowed at 0.3 s windows, which is deliberately razor-thin. With all
  bonuses it is hard but fair.

**On success** (`PendingActivity` → `inheritance_choice`), choose one:

| Reward | Kind | Effect |
|--------|------|--------|
| `manual.drowned_moon_canon` | hidden manual (mid-spirit, water/ice) | techniques: *Moon-Sinking Palm* (qi, ice), *Tide-Reversal Guard* (Counter-Art answering `qi` and `heavy` from Iron Deflect); passive *Still Water Heart* (purity +20 once; Heart Demon gain −1) |
| `item.relic_moon_drinking_scabbard` | bound relic (cannot be stolen, sold or tampered) | in Iron Deflect, every counter restores 8 Qi and cleanses 1 status |
| `tech.reflected_moon_counter` | **forbidden stance art** (`tags: ['forbidden']`, slots in any stance) | when you would be **exposed**, take mitigated damage instead and reflect 50% of the blow. Each trigger: 20% Heart Demon +1 |

Success also grants `echo.moon_inheritor`.

**On failure** (`QiyuDef.onFail`): Qi Deviation +1, Heart Demon +1, pericardium meridian damage +1. The
pool goes dark for this life (`qiyu` status `failed`).

### 8.4 Why it is designed this way

- **Discoverable without a wiki:** five clues from five systems (social, scrutiny, expedition, economy,
  eavesdropping). Any two open the door; all five make it fair.
- **Samsara-aware:** clues are `memorable`, so a later life can carry them as memory echoes (docs/06 §8)
  and go straight for the pool on Night 14.
- **Testable:** trigger conditions are pure predicates. The trial is a replayable sim; tests prove that
  a perfect input log succeeds and a log with tolerance + 1 mistakes fails.

## 9. Verification

| Property | Test (milestone) |
|----------|------------------|
| Realm table, cumulative thresholds | `tests/data/integrity.test.ts` (M0) |
| Replay determinism: same seed + inputs → identical result, 1,000 seeds per minigame | `tests/core/minigames/*.replay.test.ts` (M4) |
| Perfect-input bot achieves S; idle input achieves F; Deep-Draw spam deviates | per-minigame bot tests (M4) |
| Meridian and scripture generators always solvable / unique | property tests, 10,000 seeds (M4) |
| Doctored lattice has a unique different solution; missing verse has exactly two | (M4) |
| Setback stages and limb rules applied in combat | `tests/core/setbacks/*.test.ts` (M4) |
| Qiyu trigger predicate and trial pass/fail boundaries | `tests/core/qiyu/*.test.ts` (M7) |
