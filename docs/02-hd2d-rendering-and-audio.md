# 02 — HD-2D Rendering, Audio & Game Feel

> Everything the player sees and hears. All of it lives in `src/engine` and `src/audio`. None of it can
> change an outcome: presentation reads perceived state and reacts to `DomainEvent`s (docs/01 §4).
> The asset schema is mirrored in docs/07 §13.

## 1. Visual Target

**"A lantern-lit diorama on a monk's desk."** Pixel-art characters stand as crisp billboards in a small,
dense 3D world of stone terraces, bamboo and tiled roofs. It is seen through a long lens with heavy
tilt-shift blur, so the sect reads as a miniature. Light does the storytelling: cold blue dawns, ochre
afternoons, guttering lanterns at night.

| Rule | Value |
|------|-------|
| Pixel density | **16 texels per world unit**; characters 16×24 px (1 × 1.5 units) |
| Texture filtering | `NearestFilter` mag/min, no mipmaps, `SRGBColorSpace` |
| Camera | perspective, **fov 22°**, yaw 45°, pitch about 35°, distance 18–26 units (zoom clamp) |
| Grid | 1 tile = 1 world unit; height step 0.5 units (digit rows, docs/03 §7) |
| Palette | per-zone 24–32 colour ramps; global "ink" `#1b1a22` outlines; jade accent `#4fae8a`; blood `#a3242b` |
| Draw budget | ≤ 150 draw calls, ≤ 120k triangles, ≤ 2 shadow-casting lights, 60 fps at 1080p on an integrated GPU |

## 2. Scene Graph

```
<Canvas shadows flat dpr={[1,2]} camera={{ fov: 22 }}>
  <SceneDirector>                 ← picks scene from store.view.scene: title | diorama | battle | minigame | trial
    <TimeOfDayRig/>               ← sun, hemi, fog from LightingPreset[slot] × WeatherVisual
    <DioramaScene zone=…/>        ← instanced terrain + props + NPC/player billboards + water
    <BattleScene arena=…/>        ← separate root; diorama hidden (not unmounted) while fighting
    <WeatherParticles/>           ← rain/mist/storm instanced quads
    <PostFX/>                     ← EffectComposer stack (§5)
    <FeelDriver/>                 ← hit-stop clock, camera shake, flashes (§11)
  </SceneDirector>
</Canvas>
<UiOverlay/>                      ← React DOM above the canvas (HUD, dialogue, minigames)
```

Scene switches crossfade through an ink-wash wipe shader: a full-screen quad driven by a noise threshold,
lasting 400 ms. The diorama stays mounted during battle so returning is instant.

## 3. Diorama Construction (code-assembled)

### 3.1 ASCII zone builder

A `ZoneDef.map` (docs/07 §8) is `terrain[]` legend rows plus `heights[]` digit rows. `buildZoneMesh(zone)`
in `engine/diorama/build.ts` does the following:

1. Tiles are grouped by `(terrain, height)`. Each group becomes **one `InstancedMesh`** of unit boxes,
   scaled in Y to height × 0.5. Top faces use the terrain texture. Side faces use the terrain's "cliff"
   variant, chosen by a second UV set.
2. Cliff skirts are emitted only where neighbour height is lower. They are culled otherwise.
3. `stairs` tiles become ramps, oriented toward the lower neighbour.
4. `water` and `shallow_water` tiles get no box. Instead one merged plane per contiguous body uses the
   water shader (§3.5).
5. `roof` groups (`TileDef.roof`) spawn a roof mesh over the group's bounding box. It fades to 15%
   opacity when the player stands on a tile of that group.
6. `props[]` resolve through the Asset Manifest. Billboard props become sprites. Mesh props are box,
   cylinder, roof or plane primitives with pixel textures.

Walkability is computed **in core** (`core/world/zones.ts`, M5) from the same map, so engine and sim can
never disagree about where the player can stand.

### 3.2 Billboarded sprites

- Quad geometry: `PlaneGeometry(w/16, h/16)`, pivot at the anchor (feet). Cylindrical billboarding
  (yaw only) keeps sprites upright and stops them shearing at the steep camera pitch.
- Material: `MeshStandardMaterial` with `map`, `normalMap` (§3.3), `alphaTest: 0.5`, `transparent: false`.
  Alpha-tested quads sort correctly and **cast and receive shadows**.
- Shadows: `customDepthMaterial = MeshDepthMaterial({ depthPacking: RGBADepthPacking, map, alphaTest: 0.5 })`,
  so the shadow is the sprite's silhouette and not a rectangle (`diorama/Billboards.tsx`; first proven at M0).
- Animation: frames are packed into one atlas row per animation (`rasterizeAtlas`). The UV offset steps at
  `fps` using the engine clock, which hit-stop can pause.
- Facing: 4 directions. The camera looks from the south-east, so `S` and `E` both show a three-quarter
  **front** and `N` and `W` a three-quarter **back**. MVP sprites author the front view only:
  `paperDoll.ts` derives the back view from it, and `E`/`W` mirror `S`/`N` via `scale.x = -1`.

### 3.3 Procedural normal & roughness maps

`engine/sprites/normals.ts` (M2) derives normals from the sprite's alpha mask plus luminance:

| `PixelArtDef.normals` | Method | Use |
|---|---|---|
| `bevel` | distance-to-edge (chamfer 2 px) → height; Sobel → normal | characters, props |
| `sphere` | height = √(1 − r²) inside the mask's bounding ellipse | pots, lanterns, round rocks |
| `flat` | (0, 0, 1) | UI-like decals, paper talismans |

Terrain textures add luminance-as-height (Sobel strength 1.5). Roughness is `1 − 0.6·luma` for stone and
wood and 0.2 for water and lacquer. These are computed once per texture at load and cached in a `Map`.

### 3.4 Lighting & time of day

`LightingPreset` per `TimeSlot` (docs/07 §13):

| Slot | Sun colour / intensity / elev. | Hemi sky→ground | Fog | Lantern × | Grade |
|------|-------------------------------|-----------------|-----|-----------|-------|
| Dawn | `#ffd9b0` 1.4, 12° | `#9db7d6`→`#3c3a46` | `#c9cfdc` 12–40 | 0.4 | cool, +sat 0.05 |
| Morning | `#fff4e0` 2.2, 48° | `#b9d4ee`→`#4d4a3f` | `#dfe6ee` 20–60 | 0 | neutral |
| Afternoon | `#ffd08a` 2.0, 28° | `#e0c9a0`→`#4a3d2d` | `#e6d3b3` 18–55 | 0.2 | warm +0.15 |
| Night | `#7d8fd8` 0.35 (moon), 40° | `#1d2238`→`#0c0b10` | `#141826` 8–30 | 1.0 | blue, contrast +0.1 |

Night moonlight intensity scales with the moon phase: new 0.15, quarter 0.3, full 0.5. The Drowned Moon
Qiyu therefore *looks* different on the nights it can trigger. **Lanterns** are prop lights with
`flicker`. Intensity = base × lanternMult × (1 − flicker × 0.35 × n(t)), where n is 1D value noise from an
engine-local PRNG. At most 6 lights are live, chosen nearest to the camera target; the rest bake into
emissive only. Only the sun and one hero lantern cast shadows (PCF filtering via R3F `shadows="percentage"`; three 0.187 removed PCFSoft; 2048² sun map).
A lantern-hung zone can add a **glow** without another light (M6, `ZONE_LIGHTING` in `engine/assets/lighting.ts`):
the hemisphere fill leans toward a warm colour by `amount × lanternMult` (the ground fully, the sky a third as
much), so the Black Market's alleys read warm at night within the 6-light budget.

### 3.5 Water shader

A custom `ShaderMaterial` on merged water planes:

- Two scrolling procedural normal layers (hash-noise in GLSL), quantised to the 16 px grid
  (`floor(uv * 16) / 16`) so ripples stay pixel-crisp.
- Fresnel mix between the deep colour and the sky/hemi colour. Specular glint is from the sun, or the moon
  at night.
- Foam band where depth difference to the terrain < 0.15. This uses the depth texture, which the
  composer already has.
- The moon reflection is a pixel disc on the Moon-Drinking Pool at Night. It is drawn *offset and
  mirrored*, a diegetic hint for the Inheritance Trial (docs/04 §8).
- `uTime` comes from the engine clock (pausable). `freeze=1` pins `uTime = 0`.

### 3.6 Weather visuals

| Weather | Particles | Fog × | Sun × | Extra |
|---------|-----------|-------|-------|-------|
| clear | none | 1.0 | 1.0 | — |
| overcast | none | 1.2 | 0.6 | desaturate 0.15 |
| mist | mist (slow billboards, 300) | 0.55 | 0.7 | bloom threshold −0.1 |
| drizzle | rain (1,500 streaks) | 0.9 | 0.6 | water ripple rings |
| thunderstorm | storm (3,000 streaks) | 0.7 | 0.3 | lightning flashes: 2-frame white grade + thunder SFX, engine RNG |

## 4. The Battle Arena (HD-2D JRPG stage)

A fight never happens on the diorama grid. `start_battle` switches to `BattleScene` with the
`ArenaDef` named by the zone (`ZoneDef.arena`) or the encounter (`EncounterDef.arena`).

| Arena | Biome | Used by | Signature props & light |
|-------|-------|---------|------------------------|
| `arena.stone_ring` | stone_ring | Martial Grounds spars, honour bouts | octagonal flagstone ring, weapon racks, banners; noon top light |
| `arena.forest_clearing` | forest_clearing | Misty Foothills expeditions | mossy roots, shafts of god-rays (additive quads), drifting mist |
| `arena.back_alley` | back_alley | Black Market ambushes, Gutter Lantern jobs | wet cobbles, hanging red lanterns ×5 (flicker 0.6), crates |
| `arena.jade_summit` | jade_summit | Day 30 Afternoon bracket (M6) | a 24 × 20 stage: jade-tinted court and a flight of steps up to the elders' dais (Examiner Yan, Elder Wen, Instructor Kuang, Steward Pang), banners, incense, stone lanterns; 260 falling petals in one Points draw; crisp high sun (azimuth 150°, elevation 58°), fog pushed back ×1.6, +0.06 saturation |
| `arena.moon_pool` | moon_pool | Inheritance Trial guardian (optional) | still water, giant moon reflection |

- **Layout:** a side-by-side JRPG stage. Enemies stand on the left and allies on the right, on
  `enemySlots` (6) and `allySlots` (4) (constants `FORMATION_SLOTS`). Slot 0 is the front; the back row
  sits 1.5 units further and 0.5 units higher.
- **Stage (M3):** each arena is a small text-authored stage (`ArenaDef.stage`: legend, terrain and height
  rows, 24 × 16; the summit 24 × 20) built by the diorama's own `planDiorama`, so battles share the zones' columns,
  roofs, water, framing and lighting rig. Props are sprites placed in centred world coordinates (`y` is the
  lift above the ground under them). `ArenaDef.lighting` turns the sun and can set a lantern floor on top
  of the run's slot, weather and moon; since M6 it can also push the fog back (`fogMult`), add saturation and
  a lantern glow, while `ArenaDef.tints` recolours a terrain kind (the summit's jade paving) and
  `ArenaDef.drift: 'petals'` scatters falling petals in one draw. Each side's occupied slots are re-centred along z, so a lone duellist
  stands mid-stage. Enemy sprites are mirrored to face the allies.
- **Camera shots** (`ArenaDef.shots`):

  | Shot | When | Focus |
  |------|------|-------|
  | `establishing` | battle start | wide; held 1.6 s, then eased into the command shot |
  | `command` | the player's command phase | three-quarter over the player's shoulder; DoF on the enemy line |
  | `counter` | counter-art cinematic | low and close, fast dolly; DoF tightens to the attacker |

- **Telegraph presentation:** each enemy shows its `DeclaredIntent.shown` (never `.intent`) as a
  calligraphy glyph banner above its head, coloured by class: heavy = vermilion 斩, feint = amber 诈,
  qi = violet 掌, chant = teal 咒, strike = grey 击. Charging intents show an ink ring that fills per
  `chargeLeft`. Phantom intents (Heart Demon) render identically; that is the point.
- **Initiative timeline:** a horizontal scroll at the top of the screen shows portraits ordered by
  `nextAt`. It previews how a chosen technique's delay would reorder the turn queue before the player
  confirms.

## 5. Post-Processing Stack

The order matters. Every effect is from pmndrs `postprocessing`:

| # | Effect | Diorama | Battle | Notes |
|---|--------|---------|--------|-------|
| 1 | `TiltShift2` | blur 0.22, taper 0.6 | off | the miniature look |
| 2 | `DepthOfField` | off | focusDistance from shot, bokehScale 3 | battle focus pulls |
| 3 | `Bloom` (mipmap) | intensity 0.8, threshold 0.75 | 1.1 / 0.7 | emissive palette keys bloom |
| 4 | `HueSaturation` + `BrightnessContrast` | from `LightingPreset.grade` | same | per-slot grading; lightning adds brightness |
| 5 | `ToneMapping` | AgX | AgX | |
| 6 | `LUT3D` (M8) | the zone's mood | the arena's mood | a 16³ RGBA8 table generated in code (`postfx/lut.ts`), bent by the slot's warmth; lerps with the 600 ms slot light by rewriting one texture in place |
| 7 | `Vignette` | darkness 0.45 | 0.45 | the red backlash flash is the battle overlay's (§11) |
| 8 | `Noise` (film grain) | opacity 0.04 | 0.04 | off when `freeze=1`, on Low and under reduced motion |
| 9 | Feel overlay (custom, `postfx/FeelOverlay.ts`) | — | — | chromatic split + ink veins at Qi Deviation ≥ 2 or Heart Demon ≥ 3; the Breakthrough Flourish's bloom burst and Qi rings (§11) |

M8 moved the LUT after tone mapping. It grades display values in 0–1, and before AgX the HDR values would
clip in the table. The feel overlay reads neighbouring pixels (the split), so `PostFX` gives it an
`EffectPass` of its own. Merged into the grade's pass, its `inputBuffer` would be the ungraded frame. The
pass is switched off while there is nothing to draw (the pass before it renders to the screen instead), so
an ordinary frame pays for no extra full-screen pass.

Settings expose Low, Medium and High presets (`engine/settings.ts` `QUALITY_PROFILES`, persisted by
`ui/settings/`):

| Preset | dpr cap | Shadow map | DoF | Grain | LUT | Tilt-shift samples |
|--------|---------|------------|-----|-------|-----|--------------------|
| Low | 1 | 1024² | off | off | off | 4 |
| Medium | 1.5 | 2048² | off | on | on | 6 |
| High | 2 | 2048² | on | on | on | 8 |

## 6. Characters & Animation Set

| Anim | Frames | Notes |
|------|--------|-------|
| idle | 2 | 2 fps breathing bob (M0 sprite has this) |
| walk | 4 | 8 fps |
| stance_* | 1 each | four battle poses, one per stance; the silhouette is readable alone |
| attack | 3 | anticipation → strike → recover |
| hurt / stagger | 1 / 2 | |
| cast | 2 | talisman raise, emissive glyph |
| meditate | 2 | used in Qi Gathering background, Night slot in the dorm |

Rivals and NPCs reuse a **paper-doll** pipeline. The body base, hair, robe colour ramp and accessory are
composited at load from TAPA layers, so 15 named characters cost about 6 base drawings.

## 7. Diegetic UI in the World

- Hovering over an interactable shows a floating ink label. Activities that consume a slot show a small ⧗
  (hourglass) seal.
- NPCs show their `ScheduleEntry.doing` verb on hover. An eavesdrop opportunity shows a 👂 ripple glyph
  (rendered as pixel art, not emoji).
- Suspicion tells (docs/06 §4) render as a faint shimmer on the item or person. The shimmer appears only
  if the perceived verdict is `suspicious`.

## 8. Asset Manifest

`src/engine/assets/manifest.ts` (M2) exports one `AssetManifest` (schema in docs/07 §13). Sim data refers
to presentation only through opaque keys: `SpriteId`, `ArenaId` and prop strings. **Swapping procedural
art for hand-drawn PNGs is a manifest edit**: change a `SpriteSource` from `{ kind: 'pixel' }` to
`{ kind: 'sheet', url, normalUrl? }`. A Vitest check (M2) asserts that every `SpriteId` and prop key
referenced by data resolves in the manifest.

### 8.1 Why text-authored art

Claude Code can author, diff, review and unit-test sprites as text. `tools/render-sprite.ts` (M2) writes a
PNG preview to the scratchpad so a human or agent can look at it. `tests/engine/pixelArt.test.ts` already
validates dimensions, palette keys, and that every sprite has an idle animation.

### 8.2 TAPA — Text-Authored Pixel Art format

```ts
export const OUTER_DISCIPLE: PixelArtDef = {
  id: 'sprite.outer_disciple', width: 16, height: 24, fps: 2,
  anchor: { x: 8, y: 23 }, normals: 'bevel', castsShadow: true,
  palette: { o: '#1b1a22', s: '#e8c39e', h: '#2b2430', r: '#cfd8d3', b: '#7a9a8c', … },
  frames: { idle: [ [ '......hhhh......', … 24 rows ], [ … ] ] },
};
```

Rules:

- Each frame is `height` strings of exactly `width` characters.
- `.` is always transparent.
- Every other character must be a palette key.
- `emissive` keys render unlit, so bloom catches them.
- At most 32 palette keys per sprite.

`validatePixelArt` returns every violation, and `rasterizeFrame`/`rasterizeAtlas` produce RGBA
`Uint8ClampedArray`s that become `DataTexture`s. Both are pure and tested.

## 9. Performance Plan

- **Instancing:** terrain, bamboo, grass tufts, rain and mist all use `InstancedMesh`. Sprites with the
  same atlas share a material and are instanced via an `instanceUv` attribute (M2).
- **Texture budget:** all procedural textures are packed into ≤ 4 atlases of 1024², about 16 MB total.
- **Frame loop:** `frameloop="always"` in diorama and battle, `"demand"` in menus and under `freeze=1`.
- **Measurement:** the dev overlay shows `renderer.info`. A Playwright perf probe (M9) asserts ≤ 150
  calls in the densest zone.

## 10. Audio — Code-Only Web Audio

Zero audio files. `src/audio` is split into:

| Module | Pure? | Role |
|--------|-------|------|
| `score/` | ✓ (Vitest) | scales (`pentatonic`), motif cells and grammar (`motifCells`, `motifs`), phrases (`compose`), tension → arrangement (`tension`), affliction layers (`afflictions`), cue tables for battle, minigames and the sect (`battle`, `minigame`, `cues`) |
| `patches/` | ✓ (Vitest) | sample renderers: each voice is rendered once into a `Float32Array` (`dsp.ts` holds the filters and envelopes) |
| `voices.ts` | ✗ | the voice bank: renders each patch once per sample rate and caches the `AudioBuffer` |
| `engine.ts` | ✗ | `AudioContext`; music, SFX and ambience buses with dry and reverb sends; convolution reverb (procedural IR, `patches/reverb.ts`); master → toxicity low-pass → mute → compressor; tinnitus; `graph()` and `nodes()` diagnostics |
| `scoreLoop.ts` | ✗ | the look-ahead scheduler: wakes every 200 ms and books composed phrases 1 s ahead on the audio clock. A tension or slot change waits for the next barline; entering or leaving a battle restarts |
| `layers.ts` | ✗ | the affliction layers (§10.4): heartbeat, detune walk, whisper loop, toxicity tone |
| `director.ts` | ✗ | turns `DomainEvent`s and the scene into score, cues and UI sounds |

`ui/audio.ts` is the bridge. It reads the perceived run, computes the scene (arrangement, intensity and
affliction layers) and the battle's sound context, and feeds the director. It also maps the settings'
volumes onto the buses (ambience follows SFX). The context starts on the first gesture anywhere (pointer,
key or touch), and the graph is built then, muted or not. Browser checks run muted and count the live
nodes with `__BOJS__.audio.nodes()`.

### 10.1 Instrument patches

| Instrument | Synthesis | File |
|------------|-----------|------|
| Guzheng (古筝) | Karplus–Strong plucked string: noise burst → delay (period = 1/f) → one-pole lowpass feedback (0.996). Pitch bends (按音) via delay-time ramp +2 semitones over 120 ms. Tremolo (轮指): alternating short plucks at 12 Hz. | `guzheng.ts` |
| Dizi flute (笛子) | sine + 2nd/3rd harmonics, breath noise through a bandpass at f, slow vibrato 5 Hz ±12 cents, membrane buzz = slight saturation. | `dizi.ts` |
| Temple bell / bowl | additive inharmonic partials (1, 2.76, 5.4, 8.93) with long exponential decays. | `gong.ts` |
| Drums (堂鼓) | sine pitch-drop 180→50 Hz + noise click. | `drum.ts` |
| Drone | two detuned saws → lowpass 400 Hz, slow LFO on cutoff; a 6 s loop of whole cycles. | `drone.ts` |

### 10.2 SFX catalogue

| Cue | Trigger event | Recipe |
|-----|---------------|--------|
| Parry clang | `battle.counter` (guard) | 3 inharmonic partials (1, 2.4, 5.9 × 1.8 kHz), 25 ms noise transient, 350 ms decay, slight pitch drift |
| Qi burst | technique with Qi cost ≥ 10 | filtered noise swell (bandpass sweep 200→2,400 Hz) + sub thump |
| Talisman ignition | `cast` / chant completes | crackle (sparse random impulses) → whoosh, 600 ms |
| Cauldron crackle | pill refining, heat in band | Poisson-timed clicks, density ∝ heat |
| Cauldron hiss | heat over band | highpassed noise, gain ∝ overshoot |
| Blowout | catastrophic refine | low boom + debris crackle + 1 s ringing |
| Bamboo click | UI select | 2 short resonant bandpass pings (1.1, 2.3 kHz) |
| Scroll unfurl | open panel | lowpassed noise sweep with flutter AM |
| Slot gong | `slot_advanced` | soft bowl strike, pitch by slot (dawn highest) |
| Footsteps | free roam, per terrain | noise ticks; flagstone bright, earth dull, wood hollow (comb filter) |
| Breakthrough bells | `breakthrough` | four bowls (C5, G5, E5, C6) over 240 ms, then a phrase |
| Phantom tell | a phantom intent declared, Heart Demon ≥ 3 (§10.4) | a bowl at C6 played backwards: 350 ms swell, 1.1 s, gain 0.2 |

Recipes live in `patches/strike.ts` (clang, Qi burst, ignition, impact, drum), `craft.ts` (crackle,
blowout), `foley.ts` (bamboo click, scroll unfurl, footsteps, heartbeat, whisper) and `gong.ts` (gong,
bells, the tell). The cauldron hiss is a cue in `score/minigame.ts`.

### 10.3 Reactive pentatonic score

- **Mode by slot** (`SLOT_MODES`, shipped in M0): Dawn 徵 *zhi*, Morning 宫 *gong*, Afternoon 商
  *shang*, Night 羽 *yu*.
- **Motif grammar** (`score/motifs.ts`, M8): about 8 two-bar cells per mode, chained with weighted
  transitions. Phrases end on the mode's tonic or fifth. The guzheng carries the melody; the dizi answers
  every other phrase.
- **Tension** (`TensionState` 0–3, `score/tension.ts`) is read only from the perceived run. Exploring adds
  one each for fewer than 5 days left, a public rank below the third seat, any active setback, and a
  severe one (Qi Deviation ≥ 3, Heart Demon ≥ 3 or a crippling injury), capped at 2. A battle is 3, the
  Inheritance Trial 1, and the title, creation and the Wheel 0.
- **Cells** (`score/motifCells.ts`) are written in a compact notation over the mode's degrees: `5:1` is
  degree 5 for a beat, `6b:2` a press bend, `3t:2` a tremolo and `-:1` a rest.

  | Tension | Arrangement |
  |---------|-------------|
  | 0 | guzheng solo, sparse, 60 bpm, long reverb |
  | 1 | add dizi, 72 bpm |
  | 2 | add drums on 1 and 3, drone, 84 bpm, minor-flavoured (yu) phrasing regardless of slot |
  | 3 | battle: ostinato guzheng tremolo (轮指), drum pattern, 108 bpm |

- **Arena music** (`ArenaDef.music`): `spar` = tension 3 light; `danger` = 3 plus drone; `boss` = 3 plus
  bells on downbeats; `inheritance` = slow bells plus reversed guzheng (sample-free, using buffer reverse
  on a rendered pluck).
- Score phrasing uses a presentation PRNG seeded from `run.seed + slot`. The same run sounds the same,
  but it never touches sim RNG.

### 10.4 Affliction soundscape

| Condition | Layer |
|-----------|-------|
| Qi Deviation ≥ 1 | heartbeat (two sine thumps 55/48 Hz), tempo 60 → 90 bpm with stage |
| Qi Deviation ≥ 3 | music detunes ±25 cents, slow random walk |
| Heart Demon ≥ 1 | whisper drone: formant-filtered noise (vowels a/o/u cycling), stereo-panned |
| Heart Demon ≥ 3 | phantom intents get a *quiet* reversed-bell cue that real intents lack. This is the only tell, so skilled listeners can see through phantoms |
| Toxicity ≥ 60 | lowpass the master bus to 6 kHz; tinnitus sine 7.2 kHz at −42 dB |

The layer table is pure (`score/afflictions.ts`) and `layers.ts` plays it. The tell never lets `audio` see an
intent. `core/scrutiny/perceiveSound.ts` `perceiveUncanny(run)` lists the `{ actor, shown }` telegraphs
that ring wrong, and only while the disciple's Heart Demon is 3 or more. `ui/bridge/selectors.ts`
`selectUncanny` is its only caller, and `ui/audio.ts` the only consumer: it answers the cue table's
`tell(actor, shown)`. The UI never shows any phantom marker. The boundaries test enforces both.

## 11. Game Feel

All feel effects run on the **engine clock** (`feel/clock.ts`), a scalable `delta` that hit-stop sets to
0. The sim has already resolved; feel only delays the *showing*.

| Effect | Trigger | Spec |
|--------|---------|------|
| Hit-stop | counter success | 90 ms freeze (counter-art: 140 ms), then 1.15× playback for 200 ms to catch up |
| Hit-stop (light) | any hit ≥ 15% of target max HP | 50 ms |
| Micro camera shake | heavy hits, blowouts | trauma model: shake = trauma² × max (0.08 units, 1.2°); trauma decays 1.5/s; noise from engine PRNG |
| Calligraphic sparks | counter, parry | 12–20 instanced ink-stroke quads (tapered textures), emitted along the blade arc, gravity 0, drag 4, fade 350 ms; vermilion for counters, ink black for parries |
| Vignette flash | backlash (QD), toxicity cap | vignette darkness 0.55 → 0.85 red-tinted over 60 ms, ease out 400 ms |
| Stagger shudder | posture break | sprite x-offset ±1 px at 30 Hz for 300 ms + "崩" glyph pop |
| Slot transition | `slot_advanced` | 600 ms light-preset lerp + gong; sun arcs |
| Breakthrough | layer gained | radial bloom burst, 1-second time-dilation, bell cluster, screen-space Qi rings |

The **accessibility** settings scale shake (0–100%), disable flashes, and set hit-stop to "reduced": 50%
duration, never removed, because it helps people read counters. In M8 (`engine/settings.ts` `feelScales`):

| Setting | Effect |
|---------|--------|
| Screen shake | camera shake × 0–1 |
| No flashes | no storm lightning, the breakthrough's burst stays a soft glow (25%), the backlash vignette is held to 30%, the setback overlay does not pulse |
| Reduced motion | hit-stop × 0.5 (never 0, and the battle cues keep time with it), no camera shake, no film grain, particles drift at 20%, a steady setback overlay, no time dilation, the settings scroll does not unfurl |

The **Breakthrough Flourish** (`feel/flourish.ts`): the burst blooms in 120 ms and fades over a second.
Three jade rings open 220 ms apart, 1.3 s each. Engine time runs at 0.3× for a second, then eases back
over 0.3 s. Water, weather, lights, petals and billboards read the dilated clock (`feel/stageFx.ts`
`scaled(delta)`). The sim is not slowed: a breakthrough event only starts the show.

## 12. Verification

| Check | How |
|-------|-----|
| Sprite validity | `tests/engine/pixelArt.test.ts` (M0) |
| Manifest completeness | Vitest: every data `SpriteId` / prop / arena resolves (M2) |
| Scene boots & renders | Playwright `tests/e2e/boot.spec.ts` pixel probe (M0) |
| Night darker than day | probe mean luma, `slot=0` vs `slot=3` (M2) |
| Battle layout | probe that enemy-side alpha coverage > 0 on left third (M3) |
| Score theory | `tests/audio/pentatonic.test.ts` (M0) + `tests/audio/score.test.ts` motif grammar, tension and affliction layers (M8) |
| Audio graph builds | Playwright `audio-feel.spec.ts`: `__BOJS__.audio.nodes()` > 0 after the first gesture, muted, Title → Diorama → Battle, no console errors (M8) |
| LUT integrity | `tests/engine/lut.test.ts`: size and layout, identity within one step, monotonic, warm vs cold, every zone and arena (M8) |
| Feel under settings | `tests/engine/feelSettings.test.ts`: reduced-motion hit-stop 50% never 0, no flashes, presets, the flourish and setback curves (M8) |
| Settings persist | `tests/ui/settings.test.ts` + a reload in `audio-feel.spec.ts` (M8) |
| Reduced motion | `audio-feel.spec.ts`: feel-scale probes and a 2× screenshot (M8) |
