/**
 * @module engine/assets/sprites/enemies
 * Battle sprites for the M3 enemy roster (docs/02 §6, docs/05 §7). Three are
 * paper-doll variants of the disciple body, each with its own weapon kit:
 * the inner-court enforcer (bare fists wreathed in fire), the needle assassin
 * (a short blued dagger) and the rogue talisman chanter (bare hands, paper and
 * lightning). The moss-back boar is its own drawing. Every enemy has `idle`
 * plus the battle set `ready`, `attack`, `hurt` and `stagger` (and `cast` for
 * Qi users). Like every character they face screen-left; the battle scene
 * mirrors the enemy side so they face the allies (docs/02 §4).
 */
import type { PixelArtDef } from '../schema.ts';
import { discipleCombatAnims } from './discipleCombat.ts';
import { HEAD, OUTER_DISCIPLE } from './outerDisciple.ts';
import { BODY_X, CHARACTER_WIDTH, variant, type Rows } from './paperDoll.ts';
import { composeAnims, type Body, type Part, type Pose } from './poses.ts';
import type { WeaponKit } from './poses.ts';

/** The disciple body re-armed with another weapon kit (not registered itself). */
export function armed(kit: WeaponKit): PixelArtDef {
  return { ...OUTER_DISCIPLE, frames: { ...OUTER_DISCIPLE.frames, ...discipleCombatAnims(HEAD, kit) } };
}

const BATTLE = ['idle', 'ready', 'attack', 'hurt', 'stagger', 'cast'];

/** Inner-court enforcer (fire): crimson robes, a gilt crown on the topknot, burning fists. */
export const INNER_COURT_ENFORCER: PixelArtDef = variant(armed('bare'), {
  id: 'sprite.inner_court_enforcer',
  anims: BATTLE,
  alias: { ready: 'stance_guard', cast: 'stance_disrupt' },
  remap: { p: 'G' },
  palette: {
    r: '#b0473c', // crimson robe, lit
    R: '#86332d',
    j: '#57201f',
    w: '#eadbc0',
    b: '#26252c', // black sash
    B: '#141318',
    G: '#d9a441', // gilt crown
    g: '#8a6420',
    Q: '#ff9440', // fire (emissive)
    E: '#ffe2a6',
    Y: '#ffb066', // the swing burns
  },
  layers: [
    { x: BODY_X + 8, y: 0, rows: ['.oGGo', 'oGgGGo'] },
    // Fists wreathed in fire through the cut.
    { x: 3, y: 15, rows: ['.Q.', 'QEQ', '.Q.'], anims: ['attack'], frames: [1], follow: 'feet' },
  ],
});

/** Needle assassin (water): indigo, masked, a short blued dagger. */
export const ALLEY_NEEDLE_ASSASSIN: PixelArtDef = variant(armed('dagger'), {
  id: 'sprite.alley_needle_assassin',
  anims: BATTLE,
  alias: { ready: 'stance_evade', cast: 'stance_disrupt' },
  remap: { p: 'h' },
  palette: {
    r: '#45506c', // indigo, lit
    R: '#323b54',
    j: '#20273a',
    w: '#6a7590',
    b: '#6a2a3a', // maroon sash
    B: '#481d29',
    h: '#17161c',
    H: '#2f2d38',
    M: '#3a4152', // face cloth
    N: '#2a3040',
    x: '#a9bdd2', // blued steel
    X: '#5d6f86',
    Q: '#8fd3ff', // needles glinting (emissive)
    E: '#e6f7ff',
    Y: '#b8d8f0',
  },
  layers: [
    { x: BODY_X, y: 7, rows: ['......MMMMN.....', '.......MMNN.....'] },
  ],
});

/** Rogue talisman chanter (lightning): patched robes, a tall black hat, a wisp of beard. */
export const ROGUE_TALISMAN_CHANTER: PixelArtDef = variant(armed('bare'), {
  id: 'sprite.rogue_talisman_chanter',
  anims: BATTLE,
  alias: { ready: 'stance_disrupt' },
  remap: { p: 'c' },
  palette: {
    r: '#a39878', // patched ochre-grey
    R: '#7d7459',
    j: '#524c3a',
    b: '#5a4a7a', // violet cord
    B: '#3c3156',
    h: '#4a4450',
    H: '#6e6878',
    c: '#3b3948', // tall black-gauze hat
    C: '#615e74',
    g: '#cfc8bb', // beard
    q: '#6e6852', // patch
    Q: '#b39cff', // lightning (emissive)
    E: '#f3eeff',
    Y: '#cbbcff',
  },
  layers: [
    { x: BODY_X + 6, y: 0, rows: ['.ocCcco', '.occCco', '.occcco', 'oCcccccoo'] },
    { x: BODY_X, y: 8, rows: ['.......gg.......', '.......g........'] },
    { x: BODY_X, y: 17, rows: ['..........qq....', '..........qq....'], follow: 'feet', anims: ['idle', 'hurt'] },
  ],
  hideBack: { g: 'h' },
});

// ── The moss-back boar ───────────────────────────────────────────────────────
const pad = (rows: Rows): Rows => rows.map((r) => r.padEnd(CHARACTER_WIDTH, '.'));

/** Head, hump and barrel (rows 0–19), facing screen-left; the tusks curl up by the snout. */
const BOAR_UPPER: Rows = pad([
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  '............oMMoMMo',
  '..........ooMmmMmMMoo',
  '.........oBomMmmmmmMMoo',
  '........obBbomMmmMmmmmMMooo',
  '.......obbbbbomMmmmmMmmmmMMo',
  '......obbbebbbbomMmmmmmMmmmmo',
  '...oTobbbbbbbbbbbommmmmmmmmmBo.o',
  '..onTTbbbbbbbbbbbbbbbbbbbbbbBBoBo',
  '.oNnnTbbbbbbBbbbbbbbbbbbbbbBBBo',
  '.onnnTobbbbBBbbbbbbbbbbbbbbBBBo',
  '..ooooobbbBBBBBBbbbbbbbbbbBBBBo',
]);
const BOAR_LEGS: Rows = pad([
  '....oToobBBo.oBBooooooooBBo.oBo',
  '.......obBo..oBBo......obBo.oBo',
  '.......okko..okko......okko.oko',
]);
const BOAR_CHARGE_LEGS: Rows = pad([
  '...ooTooBBo...oBBoooooooBBBo..oBo',
  '....oBBo.oBBo.........oBBo.oBBo',
  '...okko...okko.......okko...okko',
]);
const BOAR_DUST: Part = { x: 26, y: 19, rows: ['.f.f', 'ff.f', '.fff'], fixed: true };
const BOAR_SPEED: Part = { x: 23, y: 10, rows: ['.YYYY', '', 'YYYYY', '', '..YYY'], fixed: true };
/** Gore: the snout tossed up, tusks high. */
const BOAR_TOSS: Part = { x: 0, y: 12, rows: ['..TT', '.oTTo', 'oNnnno', 'onnnnbo', '.onnnbbo'] };

const BOAR_BODY: Body = { width: CHARACTER_WIDTH, height: 24, head: BOAR_UPPER, torso: [], x: 0, torsoY: 0, skirtY: 20 };
const BOAR_POSES: Readonly<Record<string, readonly Pose[]>> = {
  idle: [
    { sink: 0, skirt: BOAR_LEGS, arm: [] },
    { sink: 1, skirt: BOAR_LEGS, arm: [] },
  ],
  ready: [
    { sink: 1, dx: 1, skirt: BOAR_LEGS, arm: [], front: [BOAR_DUST] },
    { sink: 1, dx: 0, skirt: BOAR_LEGS, arm: [] },
  ],
  attack: [
    { sink: 1, dx: 2, skirt: BOAR_LEGS, arm: [], front: [BOAR_DUST] },
    { sink: 0, dx: -3, skirt: BOAR_CHARGE_LEGS, arm: [], front: [BOAR_SPEED, BOAR_DUST] },
    { sink: 0, dx: -3, skirt: BOAR_CHARGE_LEGS, arm: [BOAR_TOSS] },
  ],
  hurt: [
    { sink: 0, dx: 2, skirt: BOAR_LEGS, arm: [], wince: true },
    { sink: 1, dx: 1, skirt: BOAR_LEGS, arm: [], wince: true },
  ],
  stagger: [
    { sink: 2, dx: 0, skirt: BOAR_LEGS, arm: [], wince: true },
    { sink: 3, dx: 0, skirt: BOAR_LEGS, arm: [], wince: true },
  ],
};

export const MOSS_BACK_BOAR: PixelArtDef = {
  id: 'sprite.moss_back_boar',
  width: CHARACTER_WIDTH,
  height: 24,
  palette: {
    o: '#1b1a22', // ink outline
    b: '#6d5b4b', // bristled hide
    B: '#4a3d33',
    m: '#5d8a3a', // moss
    M: '#8fbb58',
    n: '#a3806e', // snout
    N: '#3a2a26', // nostril
    T: '#ece3c8', // tusks
    e: '#e0402e', // eye (emissive: it glows in the dark)
    S: '#4a3d33', // eye shut
    k: '#2a2420', // hooves
    f: '#b8a888', // dust
    Y: '#efe9dc', // speed lines
  },
  frames: composeAnims(BOAR_BODY, BOAR_POSES),
  fps: 2,
  anchor: { x: 16, y: 22 },
  emissive: ['e'],
  normals: 'bevel',
  castsShadow: true,
};

export const ENEMY_ART: readonly PixelArtDef[] = [INNER_COURT_ENFORCER, ALLEY_NEEDLE_ASSASSIN, ROGUE_TALISMAN_CHANTER, MOSS_BACK_BOAR];
