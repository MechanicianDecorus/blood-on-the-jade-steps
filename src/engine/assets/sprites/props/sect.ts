/**
 * @module engine/assets/sprites/props/sect
 * Props for the six M5 sect zones (docs/03 §7): the Martial Grounds' war drum,
 * the Herb Garden's cauldrons, beds, compost and stall, the Pavilion's copy
 * desks, the Contribution Hall's ledger desks, the appraisers' tables, the
 * Black Market's lantern stalls and the Mountain Gate's archway and stelae.
 */
import type { PixelArtDef } from '../../schema.ts';
import type { Rows } from '../paperDoll.ts';
import { GLOW, INK, STONE, WOOD, propArt } from './common.ts';

/** Right-pads rows to the widest one, so a drawing's ragged right edge stays transparent. */
function box(rows: Rows): Rows {
  const w = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => r.padEnd(w, '.'));
}

/** A war drum on a timber stand: red lacquer, brass studs, a pale hide face. */
export const DRUM: PixelArtDef = propArt(
  'sprite.prop_drum',
  box([
    '......oooooooooo......',
    '....ookkkkkkkkKKoo....',
    '...okkkkkkkkkkkkKKo...',
    '...oykkkkkkkkkkKKyo...',
    '...orrrrrrrrrrrrRRo...',
    '...oyrrrrrrrrrrrRyo...',
    '...orrrrrrrrrrrrRRo...',
    '...orrrrrrrrrrrrRRo...',
    '...oyrrrrrrrrrrrRyo...',
    '...orrrrrrrrrrrrRRo...',
    '...oorrrrrrrrrrRRoo...',
    '.oWoooooooooooooooWo..',
    '.oWo..oWo....oWo..oWo.',
    '.oWo..oWo....oWo..oWo.',
    'oWWo..oWo....oWo..oWWo',
    'oooo..ooo....ooo..oooo',
  ]),
  { ...INK, ...WOOD, k: '#e6dcc0', K: '#b9ad8c', r: '#a8382c', R: '#7a2620', y: '#d6ad52' },
);

/** An appraiser's table: a blue cloth, a balance, a loupe and a little stack of jade slips. */
export const APPRAISAL_TABLE: PixelArtDef = propArt(
  'sprite.prop_appraisal_table',
  box([
    '..........oo............',
    '.........oyyo...........',
    '......o...yy...o........',
    '.....oyyyyyyyyyyo..oo...',
    '....oyo...yy...oyooGGo..',
    '...ouuuo.oyyo.ouuuoGGo..',
    'oooooooooooooooooooooooo',
    'oCCCCCCCCCCCCCCCCCCCCCco',
    'occcccccccccccccccccccco',
    'oCWoCCCCCCCCCCCCCCCCoWco',
    '.oWo................oWo.',
    '.oWo................oWo.',
    '.oWo................oWo.',
    '.ooo................ooo.',
  ]),
  { ...INK, ...WOOD, C: '#3f5a86', c: '#2c4166', y: '#d6ad52', u: '#b08d3c', G: '#7fc4a0' },
);

/** A bronze tripod cauldron over glowing coals. */
export const CAULDRON: PixelArtDef = propArt(
  'sprite.prop_cauldron',
  box([
    '..oo..............oo..',
    '.oZo..............oZo.',
    '.oZooooooooooooooooZo.',
    'oZZZZZZZZZZZZZZZZZZzzo',
    'ooooooooooooooooooooo.',
    '.oZZZZZZZZZZZZZZZzzo..',
    '.oZZZzZZZZZzZZZZZzzo..',
    '.oZZZZZZZZZZZZZZzzzo..',
    '..oZZZZZZZZZZZZZzzo...',
    '...oZZZZZZZZZZZzzo....',
    '....ooooooooooooo.....',
    '....oZo..LlL..oZo.....',
    '...oZo..lLLLl..oZo....',
    '...oo.oAAAAAAAo.oo....',
    '......ooooooooo.......',
  ]),
  { ...INK, ...GLOW, Z: '#9c7a45', z: '#6b5230', A: '#57544f' },
  { emissive: ['L', 'l'] },
);

/**
 * A terraced herb bed seen from above (a ground decal, like the meditation mat):
 * a timber kerb, dark tilled soil, furrows and rows of spirit-herb tufts.
 */
export const HERB_BED: PixelArtDef = propArt(
  'sprite.prop_herb_bed',
  [
    'oooooooooooooooooooooooooooooooo',
    'oWWWWWwWWWWWWwWWWWWWwWWWWWWwWWWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWeGgeeGgeeGgeeGgeeGgeeGgeeGgeWo',
    'oWeggeeggeeggeeggeeggeeggeeggeWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeewo',
    'owEEEEEEEEEEEEEEEEEEEEEEEEEEEEWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWeGgeeGgeeGgeeGgeeGgeeGgeeGgeWo',
    'oWeggeeggeeggeeggeeggeeggeeggeWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWEEEEEEEEEEEEEEEEEEEEEEEEEEEEWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeewo',
    'oweGgeeGgeeGgeeGgeeGgeeGfeeGgeWo',
    'oWeggeeggeeggeeggeeggeeggeeggeWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWEEEEEEEEEEEEEEEEEEEEEEEEEEEEWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWeGgeeGgeeGfeeGgeeGgeeGgeeGgeWo',
    'oWeggeeggeeggeeggeeggeeggeegfewo',
    'oweeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWEEEEEEEEEEEEEEEEEEEEEEEEEEEEWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWeGgeeGgeeGgeeGgeeGgeefgeeGgeWo',
    'oWeggeeggeeggeegfeeggeeggeeggeWo',
    'oWeeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWEEEEEEEEEEEEEEEEEEEEEEEEEEEEwo',
    'oweeeeeeeeeeeeeeeeeeeeeeeeeeeeWo',
    'oWeGgeeGgeefgeeGgeeGgeeGgeeGgeWo',
    'oWegfeeggeeggeeggeeggeeggeefgeWo',
    'oWWWWwWWWWWWwWWWWWWwWWWWWWwWWWWo',
    'oooooooooooooooooooooooooooooooo',
  ],
  { ...INK, ...WOOD, e: '#4a3a2a', E: '#3a2c20', g: '#4f8a4a', G: '#8cc96a', f: '#e8d36a' },
  // Anchored a half-tile south of centre: the decal spans its tile and the one north of it.
  { anchor: { x: 16, y: 24 }, normals: 'sphere', castsShadow: false },
);

/** Mo's garden stall: a striped awning on poles over a counter of herb baskets. */
export const GARDEN_STALL: PixelArtDef = propArt(
  'sprite.prop_garden_stall',
  box([
    '..oooooooooooooooooooooooo..',
    '.oGGggGGggGGggGGggGGggGGggo.',
    'oGGggGGggGGggGGggGGggGGggGGo',
    'oooooooooooooooooooooooooooo',
    '.oWo..o.o..o.o..o.o..o.o.oWo',
    '.oWo....................oWo.',
    '.oWo....................oWo.',
    '.oWo....................oWo.',
    '.oWo.ooooo.ooooo.ooooo..oWo.',
    '.oWooyGyGooyRyRooyGgGo..oWo.',
    'oooooooooooooooooooooooooooo',
    'oWWWWWWWWWWWWWWWWWWWWWWWWWwo',
    'owwwwwwwwwwwwwwwwwwwwwwwwwwo',
    'oWWWWWWWWWWWWWWWWWWWWWWWWWwo',
    'owwwwwwwwwwwwwwwwwwwwwwwwwwo',
    'oooooooooooooooooooooooooooo',
  ]),
  { ...INK, ...WOOD, G: '#7fa45a', g: '#e8dcb8', y: '#b39a62', R: '#b8463a' },
);

/** A compost heap: dark earth, leaf litter and a fork stuck in the top. */
export const COMPOST_HEAP: PixelArtDef = propArt(
  'sprite.prop_compost_heap',
  box([
    '..........o.........',
    '.........oWo........',
    '.........oWo........',
    '.......ooeWeoo......',
    '.....ooeEeeEeeoo....',
    '...ooeEeeyeeeEeeoo..',
    '..oeeEeeeeeEeyeeeeo.',
    '.oeEeeeyeeeeeeeEeeeo',
    'oeeeeEeeeeeyEeeeeeeo',
    'oooooooooooooooooooo',
  ]),
  { ...INK, ...WOOD, e: '#4a3a2a', E: '#6b553a', y: '#a88a3a' },
);

/** A low copying desk: paper weighted with a bar, an inkstone, a brush on its rest. */
export const COPY_DESK: PixelArtDef = propArt(
  'sprite.prop_copy_desk',
  box([
    '..........o...........',
    '...ooooooooo.....oo...',
    '..oPPPPPPPPPo...oiio..',
    '..oPqPqqPqPPo...oiio..',
    'oooooooooooooooooooooo',
    'oWWWWWWWWWWWWWWWWWWWwo',
    'owwwwwwwwwwwwwwwwwwwwo',
    '.oWo..............oWo.',
    '.oWo..............oWo.',
    '.ooo..............ooo.',
  ]),
  { ...INK, ...WOOD, P: '#efe6cf', q: '#6e6858', i: '#2a2a35' },
);

/** A ledger desk: stacked account books, an abacus, a brush. */
export const LEDGER_DESK: PixelArtDef = propArt(
  'sprite.prop_ledger_desk',
  box([
    '...oooooo...............',
    '..oBBBBBBo..............',
    '..obbbbbbo...oooooooooo.',
    '..oBBBBBBo...oWyoyoyoWo.',
    '..obbbbbbo...oWoyoyoyWo.',
    '..oBBBBBBo...oooooooooo.',
    'oooooooooooooooooooooooo',
    'oWWWWWWWWWWWWWWWWWWWWWwo',
    'owwwwwwwwwwwwwwwwwwwwwwo',
    '.oWo................oWo.',
    '.oWo................oWo.',
    '.oWo................oWo.',
    '.ooo................ooo.',
  ]),
  { ...INK, ...WOOD, B: '#4f6a8a', b: '#efe6cf', y: '#c9a24a' },
);

/** A weathered stone stele with carved columns of glyphs. */
export const STONE_MARKER: PixelArtDef = propArt(
  'sprite.prop_stone_marker',
  box([
    '...oooooo...',
    '..oAAAAaao..',
    '.oAAAAAAaao.',
    '.oAAdAAdaao.',
    '.oAAAAAAaao.',
    '.oAAdAAdaao.',
    '.oAAdAAdaao.',
    '.oAAAAAAaao.',
    '.oAAdAAdaao.',
    '.oAAAAAAaao.',
    '.oAAdAAAaao.',
    '.oAAAAAAaao.',
    '.oAAAAAAaao.',
    '.oAAAAAAaao.',
    'oAAAAAAAaaao',
    'oAAAAAAAaaao',
    'oooooooooooo',
  ]),
  { ...INK, ...STONE },
);

/** A night-market stall: a cloth canopy hung with paper lanterns, wares on a plank. */
export const LANTERN_STALL: PixelArtDef = propArt(
  'sprite.prop_lantern_stall',
  box([
    '.oooooooooooooooooooooooooo.',
    'oMMmMMmMMmMMmMMmMMmMMmMMmMMo',
    'oooooooooooooooooooooooooooo',
    '.oWo.o.....o......o.....oWo.',
    '.oWo.o.....o......o.....oWo.',
    '.oWooLo...oLo....oLo....oWo.',
    '.oWoLLLo.oLLLo..oLlLo...oWo.',
    '.oWoLlLo.oLlLo..oLLLo...oWo.',
    '.oWooLo...oLo....oLo....oWo.',
    '.oWo....................oWo.',
    '.oWo.ooo..oooo..oooo....oWo.',
    '.oWooyGyo.oRRo.ouuuuo...oWo.',
    'oooooooooooooooooooooooooooo',
    'oWWWWWWWWWWWWWWWWWWWWWWWWWwo',
    'owwwwwwwwwwwwwwwwwwwwwwwwwwo',
    'oWWWWWWWWWWWWWWWWWWWWWWWWWwo',
    'oooooooooooooooooooooooooooo',
  ]),
  { ...INK, ...WOOD, ...GLOW, M: '#4a2f4f', m: '#2f1d33', y: '#b39a62', G: '#7fc4a0', R: '#b8463a', u: '#8a8f9a' },
  { emissive: ['L', 'l'] },
);

/** The Mountain Gate's archway (牌坊): red pillars on stone plinths, a tiled roof, a gilt plaque. */
export const GATE_ARCHWAY: PixelArtDef = propArt(
  'sprite.prop_gate_archway',
  [
    '............oooooooooooooooooooooooooooooooooooooooo............',
    '..........oGTTTEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEETTTGo..........',
    '........oTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTo........',
    '......oTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTTo......',
    'o...oTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTo...o',
    'oEoTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTTtTToEo',
    'oEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEEo',
    '.oooooooooooooooooooooooooooooooooooooooooooooooooooooooooooooo.',
    '.....oooooooooooooooooooooooooooooooooooooooooooooooooooooo.....',
    '.....oPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPpppo.....',
    '.....oppppppppppppppppppppppppppppppppppppppppppppppppppppo.....',
    '.....oooooooooooooooooooooooooooooooooooooooooooooooooooooo.....',
    '.........oPPPppo.....oGKKKKKKKKKKKKKKKKKKGo......oPPPppo........',
    '.........oPPPppo.....oGKKKgggKKgggKKgggKKGo......oPPPppo........',
    '.........oPPPppo.....oGKKKKgKKKKgKKKKgKKKGo......oPPPppo........',
    '.........oPPPppo.....oGKKKgggKKgggKKgggKKGo......oPPPppo........',
    '.........oPPPppo.....oGKKKKgKKKKgKKKKgKKKGo......oPPPppo........',
    '.........oPPPppo.....oGKKKgggKKgggKKgggKKGo......oPPPppo........',
    '....ooooooooooooooooooGKKKKKKKKKKKKKKKKKKGoooooooooooooooooo....',
    '....oPPPPPPPPPPPPPPPPooooooooooooooooooooooPPPPPPPPPPPPPpppo....',
    '....oppppppppppppppppppppppppppppppppppppppppppppppppppppppo....',
    '....oooooooooooooooooooooooooooooooooooooooooooooooooooooooo....',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '.........oPPPppo.................................oPPPppo........',
    '......ooooooooooooo...........................ooooooooooooo.....',
    '......oAAAAAAAAAAAo...........................oAAAAAAAAAAAo.....',
    '......oAAAAAAAAaaao...........................oAAAAAAAAaaao.....',
    '......oAAAAAAAAaaao...........................oAAAAAAAAaaao.....',
    '......oAAAAAAAAaaao...........................oAAAAAAAAaaao.....',
    '......oAAAAAAAAaaao...........................oAAAAAAAAaaao.....',
    '......oAAAAAAAAaaao...........................oAAAAAAAAaaao.....',
    '......odddddddddddo...........................odddddddddddo.....',
    '......odddddddddddo...........................odddddddddddo.....',
    '......ooooooooooooo...........................ooooooooooooo.....',
  ],
  {
    ...INK,
    ...STONE,
    P: '#a8382c', // lacquered pillars and beams
    p: '#7a2620',
    T: '#3d4a55', // roof tiles
    t: '#2a333c',
    E: '#6a7b88', // eave edge and ridge
    G: '#c9a24a', // gilt border
    K: '#2b3a4a', // plaque
    g: '#e8c25a', // gilt glyphs
  },
);

export const SECT_PROP_ART: readonly PixelArtDef[] = [
  DRUM,
  APPRAISAL_TABLE,
  CAULDRON,
  HERB_BED,
  GARDEN_STALL,
  COMPOST_HEAP,
  COPY_DESK,
  LEDGER_DESK,
  STONE_MARKER,
  LANTERN_STALL,
  GATE_ARCHWAY,
];
