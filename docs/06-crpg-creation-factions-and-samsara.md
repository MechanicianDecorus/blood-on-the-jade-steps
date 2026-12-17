# 06 — cRPG Layer: Creation, Scrutiny, Factions, the Assessment & Samsara

> Who you are, what you can perceive, who you anger, how the month is judged, and what survives death.
> Types: `OriginDef`, `SpiritRootDef`, `TraitDef`, `FateTagDef`, `ScrutinyCheckDef`, `SkillCheckDef`,
> `DialogueTree`, `QuestDef`, `FactionDef`, `AssessmentConfig`, `DaoEchoDef`, `ReincarnationMetaState`
> (docs/07 §6, §9, §10).

## 1. Role-Playing Pillars

1. **Origins are lenses.** Each origin changes what you know, who trusts you, and which quests exist, not
   just your stats.
2. **Perception is a stat.** Low skill means you are *actually* fooled. The game shows you the lie the
   character believes (§4).
3. **Every choice is a ledger line.** Exposing, exploiting and joining corruption are all viable. Each
   leaves a Fate tag that outlives you.
4. **Death teaches, it doesn't power-level.** Samsara gives options and knowledge, never bigger numbers
   (§8).

## 2. Character Creation

### 2.1 Flow

```
Origin → Spirit Root (+ element picks) → Attributes (point-buy) → Traits → Echoes & Heirloom → Name & Seed → Confirm
```

The output is `CreationChoices` → `createRun(choices, meta, content)`. Every screen shows a live preview of
derived stats (docs/05 §3.1) and opening standing. **Seeds** default to a random phrase. The UI chooses
it, so the core stays deterministic. Seeds can be typed for challenge runs.

### 2.2 Spirit roots (`src/data/spiritRoots.ts`, M0)

| Root | id | Picks / fixed | Cultivation | Root affinity / off | Weakness × | Breakthrough tier | Unlock |
|------|----|---------------|-------------|---------------------|------------|-------------------|--------|
| Heavenly 天灵根 | `root.single_heavenly` | 1 pick | **1.4** | 1.35 / 0.7 | 1.2 | +0 | base |
| Dual 双灵根 | `root.dual` | 2 picks | 1.15 | 1.15 / 0.85 | 1.1 | +0 | base |
| Tri 三灵根 | `root.tri` | 3 picks | 0.95 | 1.05 / 0.95 | 1.0 | **+1** | base; Flow +20%/stack |
| Mottled 杂灵根 | `root.mottled` | all five fixed | 0.75 | 1.0 / 1.0 | 1.0 | **+2** | base; +10 Alchemy; Flow in any order |
| Thunder 雷灵根 | `root.variant_lightning` | lightning + wood | 1.25 | 1.4 / 0.8 | 1.15 | +0 | origin `thunderstruck_woodcutter`; sword counter power ×1.2 |
| Frost 冰灵根 | `root.variant_ice` | ice + water | 1.2 | 1.35 / 0.8 | 1.15 | +0 | echo `drowned_moon_glimpse`; disrupt counter power ×1.2 |
| Venom 毒灵根 | `root.variant_venom` | venom + earth | 1.15 | 1.3 / 0.85 | 1.1 | +0 | echo `toxic_communion`; toxicity gain ×0.5 |

There is no strictly best root. Heavenly cultivates fastest but is brittle against its overcomer and bad
off-element. Mottled is the sect's "trash root", but it is the best alchemist and the most flexible
fighter.

### 2.3 Attributes (point-buy)

- Each attribute starts at `ATTRIBUTE_BASE = 8`.
- Spend `ATTRIBUTE_POINTS = 10`, one point = +1, to at most `ATTRIBUTE_CREATION_MAX = 14` before origin
  bonuses.
- Origin bonuses apply after (+1 to +2). The hard cap is `ATTRIBUTE_MAX = 20`.
- `CreationChoices.attributeSpend` records points above base.

| Attribute | Combat | Cultivation & checks |
|-----------|--------|----------------------|
| Constitution 体 | maxHp, maxPosture, attack (½), defense (½) | Jade Steps endurance; resist injury |
| Agility 敏 | speed, attack | martial scrutiny; flee |
| Spirit 灵 | maxQi, qiAttack | alchemical and talismanic scrutiny |
| Comprehension 悟 | qiAttack (½) | scriptural scrutiny; hints in Dao Comprehension |
| Willpower 志 | qiDefense (½) | social scrutiny; Heart Demon checks; Jade Steps |

### 2.4 Origins

| Origin | id | Bonuses | Start | Hooks |
|--------|----|---------|-------|-------|
| **Fallen Apothecary Apprentice** — *Ash-Stained Hands* | `origin.fallen_apothecary` | Spirit +2, Comp +1; Alchemy +25, Social +5 | 25 stones; rusted dagger; 3 dewdrop grass; knows `cinnabar_sheen` | Pill Pavilion −20, Ouyang −25; quest `masters_last_recipe` |
| **Disgraced Mortal Duelist** — *The Thrown Blade* | `origin.disgraced_duelist` | Con +2, Agi +1; Martial insight +25 | 15 stones; outer-sect sword; knows `duelist_eye` | Martial Hall +10, Zhao −20 (the man who died was his cousin); quest `the_thrown_duel` |
| **Desperate Beggar with a Stolen Scroll Fragment** — *Gutter-Born* | `origin.desperate_beggar` | Will +2, Agi +1; Subterfuge +20, Social +10 | 5 stones; *Nameless Fragment* manual | Stewardry −15, Gutter Lantern +20, Ren Jiu +20; quest `whose_scroll` |
| **Exiled Branch-Clan Heir** — *Lan of the Lesser Hall* | `origin.exiled_heir` | Comp +2, Will +1; Scripture +20, Social +10 | 40 stones; branch jade pendant (low-spirit relic) | Stewardry +10, Scripture +10, **Lan Qiuye −30** (you are her cast-out cousin); quest `blood_of_the_branch` |
| Thunderstruck Woodcutter *(unlock)* | `origin.thunderstruck_woodcutter` | Con +1, Spirit +2; Martial +10 | 10 stones; wood axe (sabre-class) | grants the **Thunder root**; unlocked by echo `heaven_struck` |
| Pill-Poisoned Orphan *(unlock)* | `origin.pill_poisoned_orphan` | Spirit +1, Will +2; Alchemy +15 | purity 70, toxicity 30; immune to *first* Toxic Collapse | unlocked by echo `toxic_communion` |

Every origin also starts with `manual.outer_sect_sword`, the standard issue for disciples.

### 2.5 Traits (`TRAIT_POINTS = 3`)

Positive traits cost points. Flaws have negative cost and refund points. `exclusiveWith` pairs are
enforced at creation.

| Trait | Cost | Effect |
|-------|------|--------|
| Keen Nose `trait.keen_nose` | 2 | alchemical scrutiny +15 |
| Iron Stomach `trait.iron_stomach` | 2 | toxicity gain ×0.7 |
| Steady Hands `trait.steady_hands` | 2 | Pill Refining `heat_stability` ×1.2 |
| Light Sleeper `trait.light_sleeper` | 1 | Night eavesdrops in the dorm auto-succeed on suspicion |
| Silver Tongue `trait.silver_tongue` | 2 | social skill checks +10 |
| Deep Lungs `trait.deep_lungs` | 2 | Qi Gathering `greed_tolerance` +0.05 |
| Ledger Eye `trait.ledger_eye` *(unlock: echo `ledger_sight`)* | 1 | social scrutiny +20 vs `falsified_entry`/`forged_seal` |
| Gullible `trait.gullible` | −2 | social scrutiny −15 (excludes Ledger Eye) |
| Frail `trait.frail` | −2 | maxHp ×0.9 |
| Greedy Breath `trait.greedy_breath` | −1 | Deep Draw backlash ×1.25 |
| Indebted `trait.indebted` | −2 | start owing Lame Feng 2 favors; he collects |
| Tone-Deaf to Lies `trait.tone_deaf` | −1 | `revealOdds` hidden on social checks |

### 2.6 Fate & Karma tags (earned in-run)

`FateTagDef`s are attached by choices (`{ kind: 'fate_tag' }`). They carry modifiers for the rest of the
run, a polarity that feeds `meta.karma`, and optionally an echo on run end.

| Tag | Polarity | Earned by | Effect | Echo on run end |
|-----|----------|-----------|--------|-----------------|
| Whistleblower `fate.whistleblower` | virtuous | exposing corruption | Stewardry standing gains ×0.5 | `ledger_sight` |
| Ledger Buyer `fate.ledger_buyer` | ruthless | buying "arranged" merit | audit catch chance +0.1 | — |
| Ruthless `fate.ruthless` | ruthless | extortion, framing | intimidation checks +10; Heart Demon gain +1 on next betrayal | `cold_eyes` |
| Merciful `fate.merciful` | virtuous | sparing a defeated ambusher | Gutter Lantern jobs offered | — |
| Oathbreaker `fate.oathbreaker` | scar | breaking a pact | pacts refused for the run | — |
| Ninth Rat's Friend `fate.rats_friend` | bond | finishing Ren Jiu's arc as an ally | Ren Jiu endorses and testifies | `rats_friend` |

## 3. Skills & Growth

`SKILLS`: alchemy, scripture_insight, martial_insight, social_perception, talismancy, subterfuge, each
0–`SKILL_MAX` (100).

- Skills grow by use: `gain = round(xp × (1 − skill/120))`, so growth slows at high values.
- Chores pay `ChoreDef.skillXp`. Minigames pay xp to their related skill: alchemy for refining,
  scripture insight for study.
- Successful scrutiny reveals pay +2.
- Attributes do not grow in-run except through rare elixirs (+1, at most twice per run). Layers and
  tempering are the vertical axis.

## 4. Scrutiny & Social Checks — The Perception Firewall in Play

### 4.1 Hidden flaws are real

Items, manuals, ledgers, weapons, people and places can carry `HiddenFlaw`s: ground truth stored in the
run and **never** sent to the UI unperceived (docs/01 §4.1). Using a flawed thing applies its
`consequences` whether or not you noticed.

| Domain | Skill + attribute | Detects |
|--------|-------------------|---------|
| alchemical | alchemy + Spirit | `heavy_metal`, `rotten_binder`, `fire_poison`, `adulterant` |
| scriptural | scripture_insight + Comprehension | `inverted_meridian`, `missing_verse`, `tampered_line` |
| martial | martial_insight + Agility | `poison_needle`, `weakened_blade`, ambush tells |
| social | social_perception + Willpower | `falsified_entry`, `forged_seal`, lies in dialogue, rumours |
| talismanic | talismancy + Spirit | `cursed_seal` |

### 4.2 Resolution (`core/scrutiny/check.ts`, M5)

```
value = skill + 2 × (attribute − 10) + Σ scrutiny modifiers + knowledge bonus + roll(−10..+10, 'scrutiny' stream)

value ≥ concealment            → revealed   (tell shown; onReveal effects; skill xp)
value ≥ concealment − 15       → suspicion  (vague suspicion line; onSuspicion effects)
otherwise                      → deceived   (the check's `deceived` line, plausible and reassuring)
```

- **Once per target per slot.** A second look next slot gets +5 ("a closer look").
- **Knowledge** (`KnowledgeDef.scrutinyBonus`) adds a bonus against specific flaw kinds. For example,
  `know.cinnabar_sheen` gives +20 alchemical vs heavy metal. Knowledge comes from origins, quests and
  carried memory echoes.
- The UI receives only `{ type: 'scrutiny', perceived: 'genuine' | 'suspicious' | 'flawed', text }`.
  For a deceived check, `perceived` is `genuine` and `text` is the lie.

**Reference concealments:** sample heavy-metal pill 45, inverted Azure Cloud copy 55, poisoned needle 50,
the dorm wall eavesdrop 35, Pang's second ledger 40.

A starting Fallen Apothecary has alchemy 25 + Spirit 12 (+4) + cinnabar knowledge 20 = 49 ± 10. They
reveal heavy metal about 70% of the time. A Duelist has alchemy 0 and Spirit 8 (−4): at best 6 against 45, so
they are always deceived unless they pay an appraiser (§4.3).

### 4.3 Paying for inspection

Players with low skill can **pay an appraiser** (`request_appraisal`, free action, `AppraiserProfile`):

| Appraiser | Domain | Skill | Fee | Honesty |
|-----------|--------|-------|-----|---------|
| Pill Master Ouyang | alchemical | 80 | 1 favor | 85 |
| Elder Wen | scriptural | 85 | 1 favor | 90 |
| Instructor Kuang | martial | 70 | 10 stones | 75 |
| Auntie Rong | alchemical / talismanic | 55 | 15 stones | **40** |
| Lame Feng | social | 60 | 10 stones | 55 |

The appraiser rolls their own check with their skill. The result is stored in an `AppraisalRecord`
(true `outcome` plus the `verdict` the player is told). An appraiser with honesty < 50 can be **bribed by
a rival** (`bribe_appraiser`) and will *invert* the verdict for 3 days. Even paid inspection is a
trust decision.

### 4.4 Active skill checks (`SkillCheckDef`)

```
base  = skill ? skill + 2 × ((attribute ?? 10) − 10) : 3 × attribute
value = base + Σ modifiers + roll(−10..+10, 'npc' stream)
success ⇔ value ≥ difficulty
```

With `revealOdds: true`, the UI shows the exact success chance. The roll is a uniform integer over 21
values, so the odds are computable. Failure branches (`DialogueChoice.fail`) are authored, never dead
ends.

## 5. Factions

| Faction | id | Hanzi | Leader | Seat | What they want |
|---------|----|-------|--------|------|----------------|
| The Stewardry | `stewardry` | 管事院 | Steward Pang | Contribution Hall | order, quotas, quiet bribes |
| Martial Hall | `martial_hall` | 演武堂 | Instructor Kuang | Martial Grounds | strength shown honestly |
| Pill Pavilion | `pill_pavilion` | 丹阁 | Pill Master Ouyang | Alchemy Shed | purity, no poisoners |
| Scripture Pavilion | `scripture_pavilion` | 藏经阁 | Elder Wen | Scripture Pavilion | truth in texts |
| Gutter Lantern | `gutter_lantern` | 阴沟灯 | Lame Feng | Black Market | profit, secrets, survival |

- **Standing** runs from −100 to 100. Ranks (`FactionRankDef`) at −50, 0, 30 and 60 give perks, for
  example Hall prices ×0.9 at *Reliable Hand*.
- **Endorsements:** at standing ≥ 60, the leaders of the four official factions may each endorse one
  candidate at the Assessment (+100 each). The Gutter Lantern cannot endorse. It sells **testimony**:
  evidence against rivals.
- Standing changes ripple. Exposing Lan Qiuye raises Scripture standing but Steward Pang (her uncle)
  becomes an enemy.

## 6. Rivals, NPCs & Quests

### 6.1 The six rivals (docs/03 §5 simulation)

| Rival | id | Root | Start | Archetype & dirty work | Arc quest |
|-------|----|------|-------|------------------------|-----------|
| **Lan Qiuye** 兰秋叶 | `npc.lan_qiuye` | Heavenly (water) | L3, 60 merit | Steward's niece, main-branch Lan: `ledger_forgery`, `bribe_appraiser`, `false_rumor` | `quest.ledger_of_lies` |
| **Zhao Tiehan** 赵铁汉 "Iron Ox" | `npc.zhao_tiehan` | Dual (earth/metal) | L2, 40 | brute: `spike_blade`, `hire_ambush` | `quest.spiked_blade` |
| **Mo Xianling** 莫仙绫 | `npc.mo_xianling` | Dual (fire/wood) | L2, 50 | alchemist: `adulterate_herbs` | `quest.bitter_harvest` |
| **Gu Shen** 顾深 | `npc.gu_shen` | Heavenly (metal) | L3, 30 | scholar-copyist: `doctor_manual` | `quest.false_canon` |
| **Hua Yue** 花月 | `npc.hua_yue` | Tri (wood/fire/water) | L2, 45 | charmer: `scheme` (pacts, betrayal), `false_rumor` | `quest.moonlit_pact` |
| **Ren Jiu** 任九 "Ninth Rat" | `npc.ren_jiu` | Mottled | L1, 10 | survivor, **potential ally**; never sabotages unless betrayed | `quest.ninth_rat` |

### 6.2 Quest structure

`QuestDef.stages` form a small state machine. `next[]` conditions are checked after dialogue and at slot
end; `terminal` stages close the quest.

- **Origin quests** (`OriginDef.exclusiveQuests`) give each origin its own spine.
- **Rival arcs:** every rival has one, so every rival can be exposed, allied with, or out-schemed.
- **Sect jobs:** short chains from the notice board.
- Deadlines (`deadline: Day`) are real. A quest left open past its day resolves to its failure stage.

### 6.3 Example: *Ledger of Lies* (sample data)

| Stage | Trigger | What the player can do |
|-------|---------|------------------------|
| `rumor` | eavesdrop or chore rumour | — |
| `suspected` | scrutinize Pang in dialogue (social 40) | follow him at Night (stakeout) |
| `evidence` | steal or copy the second ledger (subterfuge check, or the `copy_ledgers` chore plus social 55) | **expose** (social + Will check 55): Lan's falsified merit voided, `fate.whistleblower`; **extort**: Pang owes 3 favors, `fate.ruthless`; **join**: buy your own "arranged" merit (50 stones → 80 falsified merit, `fate.ledger_buyer`) |
| `exposed` | success | Scripture standing +10; Stewardry hostile |

All three branches are viable. None is marked "correct". The audit on Day 30 (§7.2) is the only judge.

## 7. The Inner Sect Assessment (Day 30)

`AssessmentConfig`: **3 seats**, min layer **IV**, **99 steps**, weights merit 1 · step 3 · duel win 150 ·
layer 40 · endorsement 100, audit base chance 0.35, foundation reading −100 below purity 50 / +50 at
90+.

Day 30 is not playable free time. Its four slots *are* the Assessment, run by
`core/narrative/assessment.ts` (M6) for the player **and** every rival.

### 7.1 Eligibility

A candidate must be at Layer ≥ IV and not expelled. Ineligible players watch: the run ends
`missed_cutoff` with a scene of the winners.

### 7.2 Dawn: Ledger Audit 查账

- For **each** falsified ledger entry, the catch chance is `auditBaseChance` (0.35), +0.1 with
  `fate.ledger_buyer`, +0.2 if a whistleblower has exposed the Stewardry, and −0.15 per favor Pang owes
  you (at least 0.05). Rivals' falsified merit counts in 30-merit entries.
- **Caught:** all falsified merit is voided, and the penalty equals the falsified total. If the falsified
  total is ≥ 100, the candidate is **disqualified and expelled** (`expelled`).

### 7.3 Morning: The Jade Steps 玉阶 and the foundation reading

The ascent is a pressure endurance test resolved from stats, plus one final **hold** sequence (Body
Tempering T3 holds only):

```
steps = clamp(30 + 6·layer + willpower + ⌊purity/10⌋ − 8·heartDemon − 5·injury + holdBonus, 0, 99)
holdBonus = { S: 15, A: 10, B: 5, C: 0, F: −10 }
```

At the top, **Examiner Elder Yan Shuang** reads each candidate's foundation:
`foundationAdjust = purity < 50 ? −100 : purity ≥ 90 ? +50 : 0`.

### 7.4 Afternoon: The Duel Bracket 比武

The top 8 eligible candidates by provisional score (everything except duels) are seeded 1v8, 2v7… into a
3-round bracket in `arena.jade_summit`.

- The player's matches are real non-lethal battles.
- Rival-vs-rival matches use the spar resolver (docs/03 §5.2).
- Each win is worth 150. The maximum is 3 wins.

### 7.5 Night: Verdict 定榜

```
score = 1·netMerit + 3·steps + 150·duelWins + 40·layer + 100·endorsements + foundationAdjust
```

- Disqualified candidates are removed.
- The top `seats` (3) are promoted. Ties go to the higher layer, then higher net merit.
- The run ends `promoted` or `missed_cutoff`. `AssessmentResult` is stored in `RunEndRecord`.

**Reference:** Layer VI, net merit 650, 80 steps, 2 duel wins, 1 endorsement and purity 92 gives
650 + 240 + 300 + 240 + 100 + 50 = **1,580**, comfortably above the target cutoff median of 1,300
(docs/03 §5.5).

## 8. Samsara — The Wheel 轮回

### 8.1 Strict separation

| `RunSaveState` | `ReincarnationMetaState` |
|----------------|--------------------------|
| one life; deleted at run end | the profile; lives forever |
| never reads meta after `createRun` | never reads a run except the `RunEndRecord` passed to `concludeRun` |
| `carriedEchoes` copied in at creation | `echoes`, unlocks, knowledge pool, karma, history |

This is enforced by types: `reduce` takes no meta argument. A test asserts that `concludeRun` is the only
function taking both roots.

### 8.2 Dao Echoes

| Kind | How it works |
|------|--------------|
| **unlock** | permanent and passive: adds options to creation (origins, roots, traits, one heirloom choice). Burden 0. |
| **memory** | must be **carried** into a run: up to `ECHO_CARRY_SLOTS = 3` at creation. Grants knowledge (scrutiny bonuses, remembered clues, prefilled scripture cells). Each has a **burden**. |

**Burden:** starting Heart Demon += max(0, Σburden − 1). One light memory is free. Carrying a lifetime
of memories haunts you.

### 8.3 The no-stat-bloat rule

Echoes and meta **never** add raw attributes, levels, stats, currency or merit. They may add:
- **Options:** new origins, roots, traits.
- **Knowledge:** scrutiny bonuses, clues, scripture fragments.
- **One heirloom item** per run, capped at **Low-Spirit**, chosen at creation.

A veteran's advantage is *knowing*, and that is still subject to burden. Tests assert that a run created
with every unlock and no carried echoes has identical derived stats to a fresh profile's run with the
same choices.

### 8.4 Echo catalogue (MVP target: 12)

| Echo | Kind | Trigger | Grants | Burden |
|------|------|---------|--------|--------|
| `echo.toxic_communion` | unlock | end a run with toxicity ≥ 90, or die of it | Venom root; Pill-Poisoned Orphan | 0 |
| `echo.drowned_moon_glimpse` | unlock | find the Moon-Drinking Pool | Frost root | 0 |
| `echo.heaven_struck` | unlock | attempt a breakthrough during a thunderstorm | Thunderstruck Woodcutter | 0 |
| `echo.ledger_sight` | unlock | end a run as a Whistleblower | trait Ledger Eye | 0 |
| `echo.cold_eyes` | unlock | end a run Ruthless | trait Cold Eyes (intimidation +10, social scrutiny −5) | 0 |
| `echo.rats_friend` | unlock | befriend Ren Jiu | heirloom Ren Jiu's lucky copper (low-spirit relic, flee +15%) | 0 |
| `echo.ring_champion` | unlock | win 10 formal spars in one run | heirloom Kuang's practice blade (mortal sword, posture +10%) | 0 |
| `echo.cinnabar_memory` | memory | detect, or be poisoned by, heavy metal | `know.cinnabar_sheen` | 1 |
| `echo.azure_errata` | memory | study a doctored Azure Cloud copy | `know.azure_cloud_inversion` (+25, 6 prefilled cells) | 1 |
| `echo.moon_inheritor` | memory | succeed at the Inheritance | all five Drowned Moon clues remembered | 2 |
| `echo.ambush_scars` | memory | die in an ambush | ambush tells +20 martial | 1 |
| `echo.steps_remembered` | memory | reach step 99 | holdBonus +5 at the Jade Steps | 1 |

### 8.5 Run end → meta (`concludeRun`, M7)

1. Build the `RunEndRecord`: kind, slot, cause, assessment.
2. Evaluate echo triggers (`core/samsara/triggers.ts`, pure predicates over the final run) and each Fate
   tag's `echoOnRunEnd`.
3. Merge into meta (dedupe): echoes, unlocked origins, roots, traits and heirlooms; **memorable** clues
   discovered go into `cluesRemembered`; manual lattice cells solved go into `scriptureFragments`; karma
   +1 per virtuous or ruthless tag.
4. Push a `RunSummary` with a generated epitaph ("Here lies Lan Mei, who bought eighty merit and was
   caught for it. Day 30, Dawn."). Cap history at `META_HISTORY_CAP = 50`.
5. Delete the run save. Persist meta.

### 8.6 The Wheel screen

The Wheel screen is the meta menu: past lives as a scroll of epitaphs, the echo constellation (earned,
unearned silhouettes, triggers hinted once seen), and creation with the new options lit.

## 9. Verification

| Property | Test (milestone) |
|----------|------------------|
| Origins, traits and echoes reference valid ids | `tests/data/samples.test.ts` (M0), full registries (M6) |
| Point-buy rules and trait exclusivity | `tests/core/character/creation.test.ts` (M6) |
| Scrutiny thresholds and once-per-slot dedupe | `tests/core/scrutiny/check.test.ts` (M5) |
| Firewall: `perceiveItem` never leaks unrevealed tells (1,000 seeds) | (M5) |
| Bribed appraisers invert verdicts for exactly 3 days | (M5) |
| Assessment scoring golden values, audit odds, tie-breaks | `tests/core/narrative/assessment.test.ts` (M6) |
| No-stat-bloat: unlocks don't change derived stats | `tests/core/samsara/bloat.test.ts` (M7) |
| Burden formula; carry cap 3; meta history cap 50 | (M7) |
