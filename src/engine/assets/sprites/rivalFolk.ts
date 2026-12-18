/**
 * @module engine/assets/sprites/rivalFolk
 * Five of the six rivals (docs/03 §5, docs/06 §6.1); Zhao Tiehan has his own
 * body (zhaoTiehan.ts). Each is a paper-doll variant of the disciple body,
 * re-armed with a weapon kit: they walk the sect in the diorama and fight in
 * spars, so they carry the overworld set (idle, walk and their back views)
 * and the battle set (ready, attack, hurt, stagger, cast).
 *
 *   Lan Qiuye    water: pale blue silks, twin ribbons; open palms
 *   Mo Xianling  fire/wood: herb-green robes, an apron, a red cord; burning palms
 *   Gu Shen      metal: grey copyist's robes, a small black cap, inky fingers; paper slips
 *   Hua Yue      three roots: rose silks, a flower, hair to the waist; needles
 *   Ren Jiu      mottled: ragged, unpinned, a scar; a short blade
 */
import type { PixelArtDef } from '../schema.ts';
import { armed } from './enemies.ts';
import { BODY_X, variant } from './paperDoll.ts';

const RIVAL_ANIMS = ['idle', 'walk', 'ready', 'attack', 'hurt', 'stagger', 'cast'];
const OVERWORLD = ['idle', 'walk'];

export const LAN_QIUYE: PixelArtDef = variant(armed('bare'), {
  id: 'sprite.lan_qiuye',
  anims: RIVAL_ANIMS,
  alias: { ready: 'stance_guard' },
  palette: {
    h: '#1c1b26',
    H: '#3c4566',
    p: '#7fb6e6',
    r: '#b5cde3', // pale blue silk
    R: '#89a7c6',
    j: '#5a7898',
    w: '#f1f4f7',
    b: '#e2e8ee', // silver sash
    B: '#a6b4c4',
    u: '#7fb6e6', // ribbons
    U: '#4f86b8',
    Q: '#8fd3ff', // water Qi
    E: '#e6f7ff',
    Y: '#cfe8ff',
  },
  layers: [{ x: BODY_X + 12, y: 1, rows: ['.uU', 'uU.', '.uU', '..U'] }],
});

export const MO_XIANLING: PixelArtDef = variant(armed('bare'), {
  id: 'sprite.mo_xianling',
  anims: RIVAL_ANIMS,
  alias: { ready: 'stance_guard' },
  palette: {
    h: '#3b2a22',
    H: '#6b4c3b',
    p: '#c4402f', // red cord
    r: '#7f9c5e', // herb-green robe
    R: '#5f7c45',
    j: '#3e532e',
    w: '#e9e2cc',
    b: '#d27a3c', // orange sash
    B: '#94511f',
    a: '#cdb38a', // apron
    A: '#a08960',
    K: '#7a6a5e', // soot
    Q: '#ff9a4a', // fire Qi
    E: '#ffe0a0',
    Y: '#ffbe86',
  },
  layers: [
    { x: BODY_X, y: 7, rows: ['.......K........'] },
    { x: BODY_X, y: 15, rows: ['.......aaA......', '.......aaA......', '.......aaA......', '.......aaA......', '......oaaAo.....'], follow: 'feet', anims: OVERWORLD },
  ],
});

export const GU_SHEN: PixelArtDef = variant(armed('bare'), {
  id: 'sprite.gu_shen',
  anims: RIVAL_ANIMS,
  alias: { ready: 'stance_disrupt' },
  remap: { p: 'c' },
  palette: {
    h: '#26242c',
    H: '#4b4856',
    r: '#bdbcb3', // copyist's grey
    R: '#96958c',
    j: '#66655f',
    b: '#3e4a5e', // slate sash
    B: '#2a3344',
    c: '#46506a', // small slate scholar's cap
    C: '#6a7590',
    q: '#2a2a35', // ink on the fingers
    Q: '#f0e6b0', // metal Qi
    E: '#fffbe8',
    Y: '#efe8cc',
  },
  layers: [
    { x: BODY_X + 7, y: 0, rows: ['.oooo.', 'occcCo', 'occcCo', '.oooo.'] },
    { x: BODY_X + 3, y: 16, rows: ['q'], follow: 'feet', anims: OVERWORLD },
  ],
});

export const HUA_YUE: PixelArtDef = variant(armed('dagger'), {
  id: 'sprite.hua_yue',
  anims: RIVAL_ANIMS,
  alias: { ready: 'stance_evade' },
  palette: {
    h: '#2a1d2a',
    H: '#5a3a5a',
    p: '#ff8fb0',
    r: '#dc9fae', // rose silk
    R: '#b97888',
    j: '#80505e',
    w: '#f7e9ec',
    b: '#7c5c9c', // violet sash
    B: '#58407c',
    f: '#ff9fbf', // flower
    F: '#fff0a8',
    Q: '#ffb0e0', // needles glinting
    E: '#fff0fa',
    Y: '#ffd0ea',
  },
  layers: [
    { x: BODY_X + 4, y: 1, rows: ['.f.', 'fFf', '.f.'] },
    { x: BODY_X + 12, y: 5, rows: ['oho', 'ohHo', 'ohho', '.ohho', '.ohho', '..oho', '...o'], anims: OVERWORLD },
  ],
});

export const REN_JIU: PixelArtDef = variant(armed('dagger'), {
  id: 'sprite.ren_jiu',
  anims: RIVAL_ANIMS,
  alias: { ready: 'stance_evade' },
  remap: { p: 'h' },
  palette: {
    h: '#2c2620',
    H: '#4f463c',
    r: '#6e675a', // ragged robe
    R: '#555045',
    j: '#39352e',
    w: '#a39a86',
    b: '#8c7c5a', // rope belt
    B: '#5f5440',
    K: '#a8463c', // scar
    q: '#4a5a46', // patch
    Q: '#d06a5a',
    E: '#ffd0c0',
    Y: '#e0b0a0',
  },
  layers: [
    { x: BODY_X + 5, y: 0, rows: ['..o.o.o..', '.ohohoHo.', 'oh......o'] },
    { x: BODY_X, y: 7, rows: ['..........K.....', '.........K......'] },
    { x: BODY_X, y: 18, rows: ['.......qq.......', '.......qq.......'], follow: 'feet', anims: OVERWORLD },
  ],
  hideBack: { K: 'h' },
});

export const RIVAL_ART: readonly PixelArtDef[] = [LAN_QIUYE, MO_XIANLING, GU_SHEN, HUA_YUE, REN_JIU];
