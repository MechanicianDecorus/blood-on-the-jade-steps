# 05 — Combat: Stances, Telegraphs & Builds

> Turn-based, JRPG-inspired, **read-and-answer** combat. Enemies declare what they are about to do. You
> answer by holding the right one of four stances when the blow lands. The engine is **party-ready**
> (N vs M, formations, initiative timeline, ally hooks) while MVP content is **solo**.
> Types: `StanceDef`, `CounterMatrix`, `TechniqueDef`, `IntentDef`, `EnemyDef`, `EncounterDef`,
> `BattleState` (docs/07 §5). Data: `src/data/stances.ts` (M0).

## 1. Pillars

1. **Information is the weapon.** Every non-basic enemy attack is telegraphed a turn ahead. Victory comes
   from reading the telegraph, not from inflated stats.
2. **Stance is the answer, technique is the punctuation.** Holding the correct stance when an intent
   executes turns a lethal blow into a counter. Techniques shape tempo and damage around that rhythm.
3. **Your body remembers.** Injuries, meridian fractures, deviation and toxicity reshape the matrix you
   play on (§6).
4. **Builds are trifectas.** Manuals (what you can do) × roots and alchemy (what fuels it) × gear (how hard
   it lands).

## 2. Battle Flow (Conditional Turn-Based timeline)

```
start_battle(encounter)
  → spawn combatants into formation slots (allies 0..3, enemies 0..5)
  → each combatant: nextActAt = round(TIMELINE_BASE / speed) + slot (tie-break)
loop:
  active = combatant with min nextActAt (ties: allies first, then lower slot)
  clock  = active.nextActAt
  1. upkeep: statuses tick (bleed/poison/burn), stance held turns +1, Qi regen +5% max
  2. if active.declared and chargeLeft == 0 → EXECUTE intent (§4.2 resolution vs each target's stance)
     elif active.declared → chargeLeft −= 1 (still charging; stays visible)
  3. if AI: choose next intent → DECLARE (shown to player, §5)
     if player: phase = awaiting_command → BattleCommand (shift_stance? then one action)
  4. active.nextActAt += round(TIMELINE_BASE × delayMult / speed)   // TIMELINE_BASE = 10,000
  5. victory / defeat / fled checks
```

- **Declare, then execute.** An AI combatant spends its turn *declaring* an intent. The intent executes
  at the start of that combatant's **next** turn, or after `windup` extra turns for chants.
- **Everyone between those two turns** may act, shift stance, hasten or delay. Interrupting a chanting
  enemy (`interrupt` effect during windup, if `interruptible`) cancels it.
- **The timeline bar** (docs/02 §4) shows `nextActAt` order. Hovering over a technique previews how its
  `delayMult` moves you on the bar.
- **Speed matters but doesn't dominate.** At speed 20 a turn is 500 ticks. `hasten 150` brings your next
  turn about 30% sooner.

### 2.1 Player turn

1. **Stance shift:** the first shift per turn is free (`FREE_STANCE_SHIFTS_PER_TURN = 1`). Additional
   shifts cost `EXTRA_SHIFT_QI_COST = 8` Qi each. Shifting is instant and does not end the turn.
2. **One action:** `technique` (must be slotted in the *current* stance), `basic_attack`, `use_item`
   (from the 4 belt slots), `wait` (delayMult 0.6: next turn comes sooner, Qi +10%), or `flee` (if
   `fleeable`; 50% + 5% × speed gap, attempted from the back row).

Stance is then **held** until you shift again. It is what intents resolve against when they land, even
during enemy turns.

## 3. Formulas (`core/combat/formulas.ts`, M3)

### 3.1 Derived stats (protagonist)

| Stat | Formula |
|------|---------|
| maxHp | (80 + 6·Con + hpBonus[layer]) × (1 − 0.1·injury) |
| maxQi | (40 + 4·Spirit + qiBonus[layer]) × (1 − toxicity/200) |
| maxPosture | 40 + 3·Con + 5·temperingStage |
| speed | 10 + Agility |
| attack | 4 + Agility + ⌊Con/2⌋ + round(weapon.attack × tier.powerMult) |
| defense | 2 + ⌊Con/2⌋ + layer + relic bonuses |
| qiAttack | 4 + Spirit + ⌊Comprehension/2⌋ + 2·layer |
| qiDefense | 2 + ⌊Willpower/2⌋ + ⌊Spirit/2⌋ + layer |

Each stat then has its `derived` modifiers applied with the standard rule `(base + Σadd) × Πmul`
(stance, passives, relics, afflictions). The result is rounded once.

**Reference:** a Layer I disciple with all attributes 10 and a mortal sword (attack 12) has maxHp 140,
maxQi 80, posture 70, speed 20, attack 31, defense 8.

### 3.2 Damage

```
raw    = power × (1 + atk/50) × 50/(50 + def)          // atk/def = attack|defense or qiAttack|qiDefense per `scaling`
elem   = elementalMultiplier(attackElement, defenderElements)   // 1.25 / 1 / 0.8 (§3.4)
affin  = attacker is protagonist ? (rootAffinity | offAffinity | 1 for 'none') : 1
weak   = defender is protagonist and attacker element overcomes a root element ? root.weaknessMult : 1
stance = Π stance_power / counter_power modifiers of the attacker
outcome= CounterOutcomeDef.damageTakenMult (§4.2) for telegraphed intents; 1 otherwise
flow   = 1 + flowBonus × flowStacks (§4.5)
var    = 0.95 + 0.10 × combatRng.float()
damage = max(1, round(raw × elem × affin × weak × stance × outcome × flow × var))
```

`pierceGuard` ignores Iron Deflect's defense ×1.2 modifier, and makes guard *mitigate* at 0.75 instead of
0.5. That is how a Yin Qi Palm hurts a turtle.

### 3.3 Posture & Stagger

- Every hit deals posture damage of ⌈damage × 0.5⌉ × `postureTakenMult`, plus explicit `posture_damage`
  effects.
- At 0 posture the combatant is **Staggered 崩**. Their declared intent is cancelled, they lose their
  next turn, and they take **+50% damage** until that turn passes. Posture then resets to max.
- Posture regenerates 10% per own turn while not hit since your last turn.
- Iron Deflect's base counter deals 35 posture damage. Guard is the stagger engine.

### 3.4 Wu Xing elements

| Relation | Rule | Multiplier |
|----------|------|------------|
| Generating 生 | wood → fire → earth → metal → water → wood | combos (§4.5); no damage change |
| Overcoming 克 | wood ⊣ earth ⊣ water ⊣ fire ⊣ metal ⊣ wood | attacker overcomes defender: **×1.25** |
| Overcome | defender overcomes attacker | **×0.8** |
| Variants | lightning → wood, ice → water, venom → earth for all relations | + variant status riders |
| `none` | raw force | ×1 always |

Implemented and tested in `core/wuxing.ts` (M0). A defender with several elements (mottled roots,
dual-element enemies) uses the **best for the defender**.

**Variant riders:**
- lightning: +20% `shock` chance (shock = next shift costs Qi).
- ice: `chill` (delay +100).
- venom: `poison` stacks.

### 3.5 Statuses (`STATUS_IDS`)

| Status | Effect | Typical source |
|--------|--------|----------------|
| bleed | 4% maxHp per own turn | sabre, dagger techniques |
| poison | 3% maxHp per turn, stacks ×3 | venom, spiked blades |
| burn | 5% maxHp per turn; −20% healing | fire talismans |
| chill | delay +100 on apply; speed −10% | ice |
| shock | next stance shift costs +8 Qi even if free | lightning |
| stagger | posture-break state (§3.3) | posture 0 |
| sealed | cannot use techniques with qiCost > 0 | Qi Disruption counter |
| guarded | next hit's damage ×0.7 | passives |
| focused | next technique power ×1.2 | pills, talismans |
| slowed | delayMult ×1.25 | sweeps, chill |

## 4. Stances & the Counter Matrix

### 4.1 The four stances (`STANCE_DEFS`)

| Stance | Name | Always-on | Base counter (no Counter-Art slotted) |
|--------|------|-----------|----------------------------------------|
| `sword` | **Aggressive Strike 剑势** | stance_power ×1.15 | interrupt + 30-power strike |
| `guard` | **Iron Deflect 铁壁** | defense ×1.2 | 35 posture damage + 20-power riposte |
| `evade` | **Cloud Footwork 云步** | speed ×1.1 | 25-power counter-step + hasten 150 |
| `disrupt` | **Qi Disruption 截脉** | qiAttack ×1.1 | reflect 50% of the Qi blow + `sealed` 1 turn |

### 4.2 The matrix (`COUNTER_MATRIX`)

Rows are the incoming intent class; columns are the defender's stance **when the intent executes**.

| Intent class | sword | guard | evade | disrupt | Signature telegraph |
|--------------|-------|-------|-------|---------|---------------------|
| **heavy** | exposed | **COUNTER** | mitigate | neutral | *Fierce Sabre Cleave*: "raises the sabre high, weight on the back foot…" |
| **feint** | mitigate | exposed | **COUNTER** | neutral | *Feint & Leg Sweep*: "shoulder dips, eyes on your knees…" |
| **qi** | neutral | mitigate | exposed | **COUNTER** | *Yin Qi Palm*: "a cold mist gathers in an open palm…" |
| **chant** | **COUNTER** | mitigate | neutral | exposed | *Talisman Chant*: "begins chanting over a smouldering talisman (fires in 2 turns)…" (windup 1) |
| strike | neutral | mitigate | mitigate | neutral | basic attack, untelegraphed |

| Outcome | Damage taken | Posture taken | Effect |
|---------|--------------|---------------|--------|
| **counter** | ×0 | ×0 | fires the stance's Counter-Art (or base counter); hit-stop + sparks |
| mitigate | ×0.5 | ×0.5 | |
| neutral | ×1 | ×1 | |
| **exposed** | ×1.5 | ×2 | "Exposed!" |

**Invariants** (tested in `tests/data/integrity.test.ts`):
- Each telegraphed class has **exactly one** counter stance and **exactly one** exposed stance.
- Each stance counters exactly one class and is exposed to exactly one.
- `strike` has no counter and no exposure.

Every stance is therefore a bet: it answers one threat and is vulnerable to another.

### 4.3 Counter-Arts

Each stance has one **Counter-Art** slot (`StanceLoadout.counterArt`). A Counter-Art replaces the base
counter's effects when the outcome is `counter`. Its `answers: IntentClass[]` list **upgrades `mitigate`
or `neutral` to `counter`** for those classes in that stance.

- Example: *Azure Cloud Counter* (evade) answers `heavy`. Cloud Footwork now counters both feints **and**
  heavy blows.
- **It never upgrades `exposed`.** A stance's weakness is permanent. Tested.
- **The forbidden exception:** `tech.reflected_moon_counter` (`tags: ['forbidden']`, from the Drowned Moon
  Qiyu, docs/04 §8.3) is the only art that touches `exposed`. It downgrades exposed to mitigate and
  reflects 50% of the blow, at a Heart Demon cost. It is implemented as a named combat rule keyed by the
  `forbidden` tag; the integrity test allowlists exactly this one id.

### 4.4 Loadouts per stance

Each stance holds 2 **active** technique slots, 1 Counter-Art slot and 1 **passive** slot
(`StanceLoadout`). Techniques declare which `stances` they may occupy. Changing stance changes your whole
hand: four mini-decks of 2 actives, chosen out of combat.

### 4.5 Flow 势 (combo)

A **Flow stack** (max 3) is gained when:
- you land a **counter**, or
- you use a technique whose element is *generated by* the element of the previous technique you used
  (wood → fire …).

Each stack gives **+10% damage and posture damage**; tri roots get +20% per stack. Mottled roots chain
generation in any order. Taking `exposed` or `neutral` damage from a telegraphed intent clears Flow.
Flow is the skill-expression ceiling.

### 4.6 Shift economy

| Rule | Value |
|------|-------|
| First shift each own turn | free |
| Further shifts | 8 Qi each (`shock`: +8 more) |
| Shifting during enemy turns | **not allowed**. You must commit before the timeline moves. |
| `force_stance` effects | enemy sweeps can knock you into a stance (e.g. "knocked prone" → `guard`) |

## 5. Telegraphs & Enemy AI

### 5.1 Signature intents (MVP samples)

| Intent | Class | Windup | Effects | delayMult | Interruptible |
|--------|-------|--------|---------|-----------|---------------|
| `intent.fierce_sabre_cleave` | heavy | 0 | 70 metal (attack); 30 posture | 1.3 | no |
| `intent.feint_leg_sweep` | feint | 0 | 40 none; 40 posture; `slowed` 1 turn (60%) | 0.9 | no |
| `intent.yin_qi_palm` | qi | 0 | 55 water (qi_attack, **pierceGuard**); `chill` 2 (50%) | 1.0 | no |
| `intent.talisman_chant` | chant | **1** | 85 fire (qi_attack) to **all** foes; `burn` 2 (80%) | 1.0 | **yes** |
| `intent.quick_jab` | strike | 0 | 30 none | 0.8 | — |

### 5.2 AI kinds (`EnemyAi`)

- `sequence`: a fixed loop. Rival Zhao's spar pattern teaches reading: jab → cleave → sweep → cleave, repeat.
- `weighted`: draws from the pool with the `combat` stream.
- `rules`: every rule whose `AiCondition` matches joins the pool; otherwise `fallback` is used. Rules let
  enemies **punish habits**: the Bandit Cultivator answers 2+ turns of turtling in guard with a leg sweep
  (feint, the stance guard is exposed to), and answers greedy sword stance with a cleave.

Enemies never cheat. They see your stance and its held turns (what a duellist would see), never your
loadout.

### 5.3 Phantom intents (Heart Demon ≥ 3)

`BattleState.phantomsLeft` = 1, 2 or 3 per battle at 3, 4 or 5 stacks. When an enemy declares, a
`combat`-stream roll may spend a phantom. The enemy then gets `DeclaredIntent.shown` ≠ `.intent`: the
displayed telegraph is drawn from that enemy's *other* intents.

- The UI only ever renders `shown` (Perception Firewall).
- At execution the true intent resolves, and the reveal plays a distorted glass-shatter on the banner.
- Audio carries the only tell, a faint reversed-bell cue (docs/02 §10.4), so attentive players can still
  read through their own demons.

## 6. Afflictions in Combat

The out-of-combat state of your body becomes combat rules (`AfflictionCombatRule`):

| Source | Rule | Feel |
|--------|------|------|
| Qi Deviation 1/2/3 | `shift_backlash` into `sword`: 4/8/15% maxHp; technique power ×0.9/0.85 at 2/3 | red vignette flash on shift |
| ≥ 2 fractured **leg** meridians | `downgrade_counter` evade: counter → mitigate | "your leg buckles" |
| ≥ 2 fractured **arm** meridians | `downgrade_counter` guard; technique power ×0.9 | |
| Toxicity | `max_qi_mult` (1 − tox/200) | greyed Qi bar segment |
| Injury | `max_hp_mult` (1 − 0.1·injury) | |
| Heart Demon ≥ 3 | `phantom_intents` | whisper layer |

**A downgraded counter is still `mitigate`.** An injured guard still blocks. It just can't punish.

## 7. Builds — The Trifecta

### 7.1 Manuals → stances

A manual (`ManualDef`) unlocks techniques at mastery thresholds (0–100) gained through Dao Comprehension
(docs/04 §5.2). Techniques are slotted into stance loadouts. One manual rarely fills all four stances, so
builds mix two or three manuals.

| Manual (MVP samples) | Source | Unlocks |
|----------------------|--------|---------|
| `manual.outer_sect_sword` (mortal, element `none`) | Contribution Hall | *Rising Cut* (sword/evade active, mastery 0), *Steady Heart* (passive, defense ×1.05, 20), *Iron Brace Riposte* (guard Counter-Art, answers `qi`, 40) |
| `manual.azure_cloud_breathing` (low-spirit, water) | Black Market (often doctored) | *Cloud Drift Step* (evade, 0; has `corruption`), *Azure Cloud Counter* (evade Counter-Art, answers `heavy`, 50) |
| `manual.drowned_moon_canon` (mid-spirit, water/ice) | Qiyu inheritance | docs/04 §8.3 |

### 7.2 Roots, elements & alchemy

- `rootAffinity`/`offAffinity` scale technique power by element match (docs/06 §2.2). A single-root
  sword cultivator using an off-element manual loses 30%.
- **Alchemy** feeds combat through **battle pills** in the 4 belt slots, such as Qi Restoration and
  Iron-Skin (`guarded`). Pills are made in Pill Refining (docs/04 §4.3) or bought. Pill quality scales
  potency (§7.3), and pill toxicity accrues even in battle.
- Pills of your root element get +25% potency; the mottled root harmonises all.

### 7.3 Gear grades (`QUALITY_TIERS`)

| Tier | `powerMult` | `valueMult` | Frame | Where found |
|------|-------------|-------------|-------|-------------|
| Cracked 残 | 0.8 | 0.4 | ash | beggar starts, broken loot, botched pills |
| Mortal 凡 | 1.0 | 1 | iron | Contribution Hall, most loot |
| Low-Spirit 下品灵 | 1.25 | 4 | jade | Hall (expensive), black market, rare loot |
| Mid-Spirit 中品灵 | 1.55 | 12 | azure | quests, Qiyu, rival drops |
| Peak-Spirit 上品灵 | 1.9 | 40 | gold | at most one per run, only from the Qiyu or a rival arc's climax (heirlooms are capped at Low-Spirit, docs/06 §8.3) |

**Weapons** (`WEAPON_KINDS`):

| Kind | delayMult | Base attack | Rider |
|------|-----------|-------------|-------|
| sword | 1.0 | 12 | balanced; +10% sword-stance counter power |
| sabre | 1.15 | 16 | +posture damage 25%; bleed on heavy techniques |
| dagger | 0.85 | 9 | +1 free shift every other turn; poison riders |
| staff | 1.05 | 11 | +15% qiAttack; guard counters push enemies +100 ticks |

- **Relics:** 2 slots of passive modifiers. They can be bound (untamperable) or carry hidden flaws
  (`cursed_seal`).
- **Talismans:** one-shot belt items. Their casts are `chant`-free techniques, which makes them the
  answer to a stance you can't afford to leave.

### 7.4 Example builds (target archetypes for M5 balance)

| Build | Root | Stances emphasised | Plan |
|-------|------|--------------------|------|
| **Iron Wall** | single earth | guard + disrupt | stagger engine; Iron Brace Riposte answers `qi`, so guard covers heavy + qi; disrupt for chants via talismans |
| **Cloud Blade** | dual water/wood | evade + sword | Azure Cloud Counter makes evade answer heavy + feint; sword chases chants; Flow via water → wood |
| **Ash Alchemist** | mottled | all four, shallow | belt of high-grade pills; Flow in any order; wins wars of attrition |
| **Thunder Duelist** | variant lightning | sword | sword counter power ×1.2; shock punishes enemy stance changes |

## 8. Party-Ready Architecture (solo MVP)

The engine is party-ready, but MVP content is solo:

- `EncounterDef.allies[]` and `CombatantState.side/slot/controller` support up to 4 allies vs 6 enemies.
  MVP encounters ship `allies: []`.
- `TargetRule` already includes `single_ally`, `all_allies` and `front_row_enemies`.
- **Ally reaction hooks** (M3 interface, content later): `onAllyTargeted`, `onAllyCountered` and
  `onIntentDeclared` callbacks on an `AllyBrain`. These enable "Ren Jiu shouts a warning" (reveal a
  phantom) or "guard an ally" (redirect).
- AI-controlled allies use the same `EnemyAi` shapes with the sides flipped.
- Tests run 2-vs-3 synthetic battles from M3 on, so the multi-combatant paths never rot.

## 9. Encounter Tuning Targets (M3 sim harness)

| Encounter | Context | Lethal | Target (perfect-read bot / random bot win rate) | Length |
|-----------|---------|--------|-----------------------------------------------|--------|
| `enc.spar_zhao` (Zhao, stats scaled to his current layer) | spar | no | 95% / 35% | 6–10 player turns |
| `enc.foothill_ambush` (bandit) | ambush | **yes** | 90% / 20% | 5–9 |
| Assessment duel (Layer 5 rival) | duel | no | 75% / 5% | 8–14 |

- A **perfect-read bot** always holds the counter stance for the declared `shown` intent.
- A **random bot** picks uniformly from legal commands.
- The gap between the two *is* the game. The M3 harness asserts it stays ≥ 50 percentage points.

## 10. Verification

| Property | Test (milestone) |
|----------|------------------|
| Matrix totality and one-counter/one-exposed invariants | `tests/data/integrity.test.ts` (M0) |
| Wu Xing relations | `tests/core/wuxing.test.ts` (M0) |
| Timeline ordering, ties, hasten/delay | `tests/core/combat/timeline.test.ts` (M3) |
| Golden damage values for reference stat blocks | `tests/core/combat/formulas.test.ts` (M3) |
| Counter-Arts never upgrade `exposed` (except the allowlisted forbidden art) | integrity (M3) |
| Phantoms never leak `intent` through selectors | firewall tests (M3/M5) |
| Bot win-rate bands | `tests/sim/combat.balance.test.ts` (M3, 1,000 seeds) |
| 2v3 party battles complete without invariant errors | `tests/core/combat/party.test.ts` (M3) |
