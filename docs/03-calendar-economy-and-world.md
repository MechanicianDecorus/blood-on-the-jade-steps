# 03 — Calendar, Economy & World

> The 30-day lunar loop, what costs time and what doesn't, the sect's economy, the rival simulation
> that competes with you for three seats, and the Outer Sect map.
> Types: `CalendarState`, `ZoneDef`, `NpcDef`, `RivalDef`… (docs/07 §8). Constants: `src/core/constants.ts`.

## 1. The Lunar Month

### 1.1 Slots

| Constant | Value |
|----------|-------|
| `CAMPAIGN_DAYS` | 30 |
| `SLOTS_PER_DAY` | 4 — **Dawn 晨, Morning 午前, Afternoon 午后, Night 夜** |
| `TOTAL_SLOTS` | 120 (index 0 = Day 1 Dawn … 119 = Day 30 Night) |
| `PLAYABLE_SLOTS` | 116: Days 1–29 are the player's to spend |
| `ASSESSMENT_FIRST_SLOT` | 116: Day 30 is the Inner Sect Assessment (docs/06 §7) |

Conversions live in `core/calendar/time.ts` (M0, tested): `slotIndexOf(day, slot)`, `dayOf(i)`,
`timeSlotOf(i)`, `moonPhaseOf(day)`, `isPlayableSlot(i)`, `slotsUntilAssessment(i)`, `describeSlot(i)`.

**Pacing target:** about 116 committed slots at 60–90 s average (minigames are 20–60 s; free roam fills
the rest), giving a **2–3 hour run**.

### 1.2 Moon phases

| Days | Phase | Cultivation × | Notes |
|------|-------|---------------|-------|
| 1 | new 朔 | 0.85 | Heart Demon checks +10 concealment |
| 2–7 | waxing crescent | 1.0 | |
| 8 | first quarter | 1.0 | |
| 9–14 | waxing gibbous | 1.15 | |
| 15 | **full 望** | 1.3 | Qi Deviation gain +1 on catastrophic results (greed is punished harder) |
| 16–21 | waning gibbous | 1.15 | |
| 22 | last quarter | 1.0 | |
| 23–29 | waning crescent | 1.0 | |
| 30 | new 朔 | — | Assessment Day |

### 1.3 Other per-slot multipliers (Qi Gathering)

| Source | Multiplier |
|--------|-----------|
| Dawn slot ("first breath of the day") | 1.1 |
| Weather: mist | 1.1 |
| Weather: thunderstorm, for wood or lightning roots | 1.2 |
| Toxicity | × (1 − toxicity/200) |
| Root `cultivationSpeed` | 0.75–1.4 (docs/06 §2.2) |
| Modifiers `cultivation_gain` | via the `(base + Σadd) × Πmul` rule |

## 2. Weather

### 2.1 Generation

Weather is **per day**. All 30 days are generated at `createRun` from the `weather` stream, so the
forecast is fixed per seed (`CalendarState.weather[day-1]`). Day 1 and Day 30 are forced `clear`.

The first-order Markov chain below uses integer per-mille weights, rows = today and columns = tomorrow:

| from \ to | clear | overcast | mist | drizzle | thunderstorm |
|-----------|-------|----------|------|---------|--------------|
| clear | 500 | 220 | 140 | 100 | 40 |
| overcast | 250 | 300 | 150 | 200 | 100 |
| mist | 300 | 200 | 300 | 150 | 50 |
| drizzle | 200 | 250 | 150 | 250 | 150 |
| thunderstorm | 350 | 250 | 150 | 200 | 50 |

### 2.2 Forecasting

The player sees today's weather and **tomorrow's** for free. *Old Sweeper Bai* forecasts up to 3 days
ahead when his attitude is ≥ 20. The *Almanac of Clouds* (a key item) reveals the whole month. Planning
around weather is part of the Qiyu puzzle.

### 2.3 Guarantee windows

For each `QiyuDef` with `guaranteeWindow: true`, after generation: if no day in `window.days` has a
weather in `window.weathers`, pick one of those days with the weather stream and set it to
`window.weathers[0]`. This is a deterministic post-pass, tested per seed. The Drowned Moon window
(days 14–16, Night, clear or mist) is therefore **always reachable at least once**. A seed may also offer
2 or 3 valid nights.

## 3. Time Costs: Free Roam vs Slots

### 3.1 Free (no slot consumed)

- Walking the diorama, changing zones, examining objects, reading notice boards.
- Talking. Dialogue choices with skill checks (docs/06 §4.4).
- **Eavesdropping** on scheduled NPCs (`ScheduleEntry.eavesdrop`).
- **Scrutiny**: inspecting items, people, ledgers and manuals (docs/06 §4). Free, but once per target per
  slot (`world.slotKeys` dedupe).
- Trading at open stalls and the Contribution Hall counter. Paying appraisers.
- Equipping gear and arranging stance loadouts.

### 3.2 Slot-consuming endeavours (`SLOT_ACTIVITIES`)

| Activity | Where | Minigame / resolution | Typical yield |
|----------|-------|-----------------------|---------------|
| `cultivate` | dorm mat, quiet spots | Qi Gathering (or Meridian Circulation for breakthrough or clearing) | progress 8–60 × mults |
| `refine_pill` | Alchemy Shed cauldron | Pill Refining | 1–3 pills; toxicity risk |
| `study_scripture` | Scripture Pavilion | Dao Comprehension | manual mastery; corruption detection |
| `sect_chore` | per `ChoreDef.zone` | auto-resolve with skill roll; some chores use Body Tempering | merit 15–35, skill XP, rumours |
| `expedition` | Mountain Gate | node crawl, 3–4 nodes, battles possible | herbs, stones, clues, injuries |
| `formal_spar` | Martial Grounds ring | turn-based battle | merit 30–60 on win; standing |
| `rest` | dorm | none | HP/posture full; injury −1 (if ≤ 1); Qi Deviation −1 on two consecutive rests |
| `treatment` | Physician Su / Elder Wen | cure options (docs/04 §6) | setback reduction for stones or favors |
| `stakeout` | any zone | auto-resolve; martial or social insight | reveals rival traces placed this day in that zone (+20 to the scrutiny roll) |

**Body Tempering** is a chore variant ("Martial Forms drill" at the Martial Grounds) that also counts as
`sect_chore` for merit. Tempering stages raise max posture (docs/05 §3.1).

### 3.3 Slot pipeline (`core/run/pipeline.ts`, M1)

```
commit_activity ─▶ validate (zone/time/conditions/run not ended)
                ─▶ resolve:
                     instant   → effects
                     minigame  → run.pending = { seed from 'minigame' stream, tier, context }
                                 … UI plays … resolve_minigame(inputs) → replay → effects
                     expedition→ run.pending = nodes; step through; battles nest via run.battle
                ─▶ endSlot():
                     1. rivals act (registry order, 'rivals' stream) → traces, merit, sabotage effects
                     2. pending sabotage lands on the player (spiked blade, adulterated herbs…)
                     3. if next slot is Dawn: daily ticks (setback natural decay, toxicity −5,
                        merchant restock, quest day timers)
                     4. slot += 1; schedules re-resolved; Qiyu windows evaluated
                     5. world.slotKeys = []; emit slot_advanced (UI autosaves)
                     6. if slot === ASSESSMENT_FIRST_SLOT → begin Assessment flow
```

Order matters and is fixed. Rival actions resolve **after** the player's, so the player can never react
within the same slot to sabotage that happens in it.

## 4. Economy

### 4.1 Currencies

| Currency | Earned by | Spent on | Notes |
|----------|-----------|----------|-------|
| **Merit 贡献** (`merit.earned − merit.spent`) | chores, spar wins, quest rewards, turning in expedition loot | Contribution Hall: manuals, pills, gear, pavilion access | **The Assessment reads net merit.** Every purchase costs you ranking. This is the central economic tension. |
| **Spirit stones 灵石** | expedition finds, selling items, black-market jobs, some origins | black market, appraisals, bribes, treatment | not counted at the Assessment |
| **Favors 人情** (`social.favors[npc]`) | quests, helping NPCs, keeping secrets | free appraisals, treatment, testimony, endorsements | signed; negative means you owe them |
| **Falsified merit** | having merit "arranged" by Steward Pang (50 stones → 80 merit), buying forged lines from Lame Feng, forging them yourself (`subterfuge`) | — | counts at the Assessment **unless audited** (docs/06 §7.2) |

Starting purse by origin: 5–40 stones, 0–20 merit (docs/06 §2.4).

### 4.2 Price model

`price = round(baseValue × tier.valueMult × market.priceMult × Π price modifiers)`

| Item type | baseValue (stones) | Hall price (merit) |
|-----------|-------------------|--------------------|
| herb | 2 | — (garden quota) |
| pill (tier 1) | 12 | 20 |
| talisman | 8 | 15 |
| weapon (mortal) | 30 | 60 |
| relic | 50 | 120 |
| manual (copy) | 40 | 80–200 |

Quality value multipliers are cracked 0.4, mortal 1, low-spirit 4, mid-spirit 12, peak-spirit 40
(docs/05 §7.3). Merit is priced separately in `MerchantProfile.currency: 'merit'`.

### 4.3 Markets

| Market | Open | Currency | `priceMult` | Flaw chance | Notes |
|--------|------|----------|-------------|-------------|-------|
| Contribution Hall | Morning, Afternoon | merit | 1.0 | 2% (rises if the Steward is bribed) | official, audited |
| Black Market (鬼市) | **Night only** | stones | 0.6 | 25–40% | rare stock, forged ledger lines, unregistered manuals |
| Garden stall (Mo Xianling) | Afternoon | stones | 0.9 | 10% baseline; 60% after her `adulterate_herbs` | a rival's shop |

Merchants restock every `restockEveryDays` at Dawn from `StockEntry` weights, using the `loot` stream.
Each stocked instance rolls `flawChance` and draws from `flawPool`. This makes the black market a
deliberate scrutiny gauntlet.

## 5. The Rival Simulation

Six named rivals (docs/06 §6) are simulated **every slot, headlessly**, as agents with the same
currencies the player has.

### 5.1 Action choice

Per slot, each non-expelled rival picks a `RivalAction` from `RivalDef.weights`. The weights are then
multiplied by situational factors:

| Situation | Effect on weights |
|-----------|-------------------|
| injury ≥ 1 | rest ×3 |
| at a bottleneck layer with progress full | cultivate ×2 (breakthrough attempt) |
| days left ≤ 7 | chore ×1.5, sabotage ×1.5 + aggression/100 |
| rival is in the projected top 3 | sabotage ×0.5 (nothing to gain) |
| projected rank 4–6 | sabotage ×(1 + aggression/50) |
| `pact: 'allied'` with the player | never targets the player |

### 5.2 Action resolution

| Action | Result |
|--------|--------|
| cultivate | progress += roll(`cultivationPerSlot`) × moon × dawn; breakthrough at bottlenecks: 70% success, else injury +1 |
| chore | merit += roll(`meritPerChore`) |
| spar | pair with another sparring rival, or a nameless disciple. Win chance = 0.5 + 0.08 × layer gap; winner gains `meritPerSpar`, loser 25% injury |
| expedition | 60% stones 10–30, 25% nothing, 15% injury |
| alchemy | progress pill: next cultivate ×1.3; 10% toxicity incident (skip a slot) |
| bribe | falsifiedMerit += 20–40 (ledger forgery), or flip an appraiser's honesty for 3 days |
| sabotage | choose method from `sabotage.methods`, target by `targeting`; create a `TraceRecord`; apply effect (§5.3) |
| scheme | Hua Yue only: proposes or breaks pacts, plants rumours (`standing −`) |
| rest | injury −1 |

### 5.3 Sabotage methods → consequences

| Method | When it targets the player | Trace (scrutiny to find) |
|--------|----------------------------|--------------------------|
| `spike_blade` | equipped weapon gains a `poisoned_needle` flaw (martial, conc. 50) | oil smear on the weapon rack (martial 45) |
| `adulterate_herbs` | garden herbs and the next 2 purchases gain `rotten_binder` or `heavy_metal` | mismatched soil on herb beds (alchemical 40) |
| `doctor_manual` | the Pavilion copy you study next carries `inverted_meridian` | fresh ink in the margins (scriptural 50) |
| `false_rumor` | standing −8 with a faction | gossip chain (social 35, needs eavesdrop) |
| `ledger_forgery` | rival falsifiedMerit += 30 (doesn't hurt you directly; it outranks you) | doctored entry in the ledgers (social 55, via `copy_ledgers` chore) |
| `bribe_appraiser` | that appraiser's verdict on your next item is inverted | a coin purse at the stall (social 50) |
| `hire_ambush` | your next expedition's first node is an `ambush` against `arena.back_alley` thugs | hired thug brags at Night in the Black Market (social 40) |

### 5.4 Exposure

Discovered traces become **evidence** (`TraceRecord.discovered`). Presenting evidence costs no slot. It is
a dialogue with Steward Pang (stewardry) or an elder, whose response depends on standing:

- The rival is exposed: `falsifiedMerit` is zeroed and merit −50. On a second exposure, or a third
  sabotage, they are **expelled**.
- The player gains `standing +10` with the judging faction and Fate tag `fate.whistleblower`.
- **Risk:** weak evidence (only *suspicion*-tier observations) can backfire as a false accusation:
  standing −10 and the rival's paranoia +20.

### 5.5 Balance targets (enforced by the M5 harness)

Over 1,000 seeds with a passive player:

- The 3rd-seat cutoff score (docs/06 §7) has a median of **1,300**, with 80% of seeds in **1,100–1,500**.
- At least one rival is expelled in about 15–30% of seeds.
- No rival is expelled in more than 40% of seeds.
- At least one sabotage targets the player in ≥ 90% of seeds where the player is in the projected top 4.

## 6. NPCs & Schedules

Every `NpcDef.schedule` gives a base location per `TimeSlot` plus conditional overrides. The first
matching override wins. Schedules resolve at slot start, so NPC positions are part of the deterministic
state.

| NPC | id | Faction | Role | Typical day |
|-----|----|---------|------|-------------|
| Steward Pang Fu 庞福 | `npc.steward_pang` | stewardry | ledger keeper, merit counter, bribable | Hall (Morn/Aft), Courtyard (Dawn), Black Market (some Nights) |
| Instructor Kuang Lie 匡烈 | `npc.instructor_kuang` | martial_hall | spar referee, martial appraiser | Martial Grounds all day; absent Night |
| Pill Master Ouyang Qin 欧阳琴 | `npc.pill_master_ouyang` | pill_pavilion | alchemy mentor, honest alchemical appraiser | Alchemy Shed |
| Physician Su Wan 苏婉 | `npc.physician_su` | pill_pavilion | treatment, toxicity cures | Courtyard infirmary |
| Elder Wen 温长老 | `npc.elder_wen` | scripture_pavilion | scriptural appraiser, Qi Deviation cures, endorsements | Pavilion upper floor (Morn), absent Afternoon |
| Auntie Rong 荣婶 | `npc.auntie_rong` | gutter_lantern | Black Market appraiser (bribable, honesty 40) | Black Market (Night) |
| Lame Feng 跛冯 | `npc.lame_feng` | gutter_lantern | fixer: forged ledger lines, jobs, rumours | Black Market (Night), Courtyard (Dawn, begging) |
| Old Sweeper Bai 白老 | `npc.sweeper_bai` | none | weather lore, the Drowned Moon's first clue | Jade Steps (Dawn), Courtyard (Afternoon) |
| Examiner Elder Yan Shuang 严霜 | `npc.examiner_yan` | none | Day 30 Assessment judge | appears Day 28+ |

Rivals are also `NpcDef`s with schedules. Their location usually reflects their last action. Zhao at the
Martial Grounds after a spar is a chance to eavesdrop.

### 6.1 Eavesdropping

An `EavesdropDef` is attached to a schedule entry. Standing within 3 tiles for one dialogue beat triggers
a `SkillCheckDef` (usually `social_perception`). Success shows `lines` and applies `effects` (clues,
quest stages, knowledge). Failure gives fragmentary lines. A critical failure (rolled ≤ −8) means you are
noticed: attitude −5.

## 7. The Outer Sect Map

Eight compact zones, each **24–32 × 16–20 tiles**, built from ASCII maps (docs/02 §3.1). Dense, not
large: every screen has 3 or more things to examine.

```
                         ┌───────────────────────────┐
                         │  Mountain Gate / Misty     │  ← 99 Jade Steps (Assessment),
                         │  Foothills 山门·雾麓        │    Moon-Drinking Pool (hidden)
                         └─────────────┬─────────────┘
        ┌──────────────────┐    ┌──────┴───────┐    ┌──────────────────────┐
        │ Scripture        │────│   Outer      │────│ Martial Grounds      │
        │ Pavilion 藏经阁   │    │ Courtyard    │    │ 演武场               │
        └──────────────────┘    │ 外门广场      │    └──────────────────────┘
        ┌──────────────────┐    │  (hub)       │    ┌──────────────────────┐
        │ Contribution     │────│              │────│ Spirit Herb Garden & │
        │ Hall 贡献堂       │    └──┬────────┬──┘    │ Alchemy Shed 灵药园   │
        └──────────────────┘       │        │       └──────────────────────┘
                     ┌─────────────┴──┐  ┌──┴──────────────────┐
                     │ Bamboo         │  │ Back-Alley Black    │
                     │ Dormitories 竹舍│──│ Market 鬼市 (Night)  │
                     └────────────────┘  └─────────────────────┘
```

| Zone | id | Arena | Key interactables | Activities |
|------|----|-------|-------------------|-----------|
| Outer Courtyard | `zone.outer_courtyard` | stone_ring | notice board (quests), infirmary, well, sweeper's broom | treatment |
| Bamboo Dormitories | `zone.bamboo_dormitories` | back_alley | your meditation mat, your chest (tamperable stash), the thin wall (Night eavesdrop) | cultivate, rest |
| Martial Grounds | `zone.martial_grounds` | stone_ring | sparring ring, wooden dummies, weapon rack (spiked-blade traces) | formal_spar, sect_chore (Martial Forms), stakeout |
| Spirit Herb Garden & Alchemy Shed | `zone.herb_garden` | forest_clearing | herb beds, cauldrons, Mo's stall, compost (adulterant traces) | refine_pill, sect_chore (weeding) |
| Scripture Pavilion | `zone.scripture_pavilion` | stone_ring | shelves (manual copies), copy desk, upper floor (permit), rotted manual with marginalia | study_scripture, sect_chore (copying) |
| Contribution Hall | `zone.contribution_hall` | stone_ring | merit counter, ledger archive, task board | sect_chore (`chore.copy_ledgers`) |
| Back-Alley Black Market | `zone.black_market` | back_alley | stalls (Night), Auntie Rong's appraisal table, Lame Feng's corner | (free trades); stakeout |
| Mountain Gate / Misty Foothills | `zone.mountain_gate` | forest_clearing | gate, the 99 Jade Steps, foothill trail, the Moon-Drinking Pool (`obj.moon_drinking_pool`, only on the ninth landing in a Qiyu window) | expedition |

Map authoring rules (validated by `tests/data`, M5):
- Rows have equal width.
- Every legend key is used and defined.
- Heights are digits.
- Every exit tile is walkable.
- The spawn and all interactables are reachable by BFS from the spawn.
- Height steps between walkable neighbours are ≤ 1, unless one of them is `stairs`.

## 8. Expeditions & Chores

### 8.1 Expeditions

`ExpeditionDef` lists `minLayer`, `danger` 1–5, a node count range, and a weighted node table. Nodes are
drawn at commit and shown as a path of glyphs, so the player sees *kinds* in advance but not outcomes.

| Expedition | Min layer | Danger | Nodes | Signature |
|------------|-----------|--------|-------|-----------|
| `exp.misty_foothills` | 1 | 1 | 3–4 | herbs, beasts, the stele (clue) |
| `exp.bandit_ridge` | 3 | 3 | 4 | ambushes, stolen goods (stones), wanderer duels |
| `exp.drowned_valley` | 5 | 4 | 4–5 | ruins (manual fragments), shrines (Heart Demon risk), rare herbs |

Leaving mid-expedition is allowed between nodes and still consumes the slot.

### 8.2 Chores

Chores are reliable merit (15–35) plus skill XP and **a rumour chance**, the social glue of the run. Ten
chores at M5, at least one per zone. `chore.copy_ledgers` (Contribution Hall) is special: it lets the
player *see* the ledgers, which is the main way to find `ledger_forgery` traces.

## 9. Verification Hooks

| Property | Test (milestone) |
|----------|------------------|
| Slot math and moon table | `tests/core/calendar.test.ts` (M0) |
| Weather chain rows sum to 1000; Day 1/30 clear; guarantee window holds for 10,000 seeds | `tests/core/calendar/weather.test.ts` (M1) |
| Pipeline order (rival acts after player; Dawn ticks) | `tests/core/run/pipeline.test.ts` (M1) |
| Free actions never advance `calendar.slot` | property test over random free commands (M1) |
| Zone maps legal and reachable | `tests/data/zones.test.ts` (M5) |
| Rival balance bands | `tests/sim/rivals.balance.test.ts` (M5, 1,000 seeds) |
