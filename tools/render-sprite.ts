/**
 * render-sprite: zoomed PNG contact sheets of TAPA sprites for visual review
 * (docs/02 §8.1, docs/08 M2). Every animation row is drawn as authored and
 * mirrored (the facing the engine derives with scale.x = -1), on a dark panel,
 * a light panel and a flat silhouette panel, plus a 1:1 game-scale strip.
 *
 *   node tools/render-sprite.ts                       all sprites → artifacts/sprites/
 *   node tools/render-sprite.ts --sprite sprite.outer_disciple --scale 8
 *   node tools/render-sprite.ts --out /some/dir --list
 *   node tools/render-sprite.ts --lineup [--sprite sprite.prop_]   first frames side by side (id prefix)
 *   node tools/render-sprite.ts --terrain             procedural terrain tiles + normals
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { PixelArtDef } from '../src/engine/assets/schema.ts';
import { SPRITE_ART } from '../src/engine/assets/sprites/index.ts';
import { rasterizeFrame, validatePixelArt } from '../src/engine/sprites/pixelArt.ts';
import { Canvas } from './lib/png.ts';

const DARK: [number, number, number] = [0x23, 0x22, 0x2b];
const LIGHT: [number, number, number] = [0xd9, 0xd2, 0xc3];
const SIL_BG: [number, number, number] = [0xf2, 0xee, 0xe6];
const INK: [number, number, number] = [0x1b, 0x1a, 0x22];
const GROUND: [number, number, number] = [0x8a, 0x84, 0x74];

function sheet(def: PixelArtDef, scale: number): Canvas {
  const anims = Object.entries(def.frames);
  const rows = anims.flatMap(([name, frames]) => [
    { name, frames, mirror: false },
    { name: `${name} (mirrored)`, frames, mirror: true },
  ]);
  const cols = Math.max(...anims.map(([, f]) => f.length));
  const pad = Math.max(2, scale);
  const cellW = def.width * scale + pad;
  const cellH = def.height * scale + pad;
  const panelW = cols * cellW + pad;
  const panelH = rows.length * cellH + pad;
  const stripH = def.height * 2 + pad * 2;
  const canvas = new Canvas(panelW * 3, panelH + stripH, [0x10, 0x10, 0x14]);
  const panels: { x: number; bg: [number, number, number]; tint?: [number, number, number] }[] = [
    { x: 0, bg: DARK },
    { x: panelW, bg: LIGHT },
    { x: panelW * 2, bg: SIL_BG, tint: INK },
  ];
  for (const panel of panels) {
    canvas.fillRect(panel.x + 1, 1, panelW - 2, panelH - 2, panel.bg);
    rows.forEach((row, r) => {
      row.frames.forEach((frame, c) => {
        const img = rasterizeFrame(def, frame);
        const x = panel.x + pad + c * cellW;
        const y = pad + r * cellH;
        // Anchor marker: one scaled pixel under the feet.
        canvas.fillRect(x + def.anchor.x * scale, y + (def.anchor.y + 1) * scale - 2, scale, 2, [0xa3, 0x24, 0x2b]);
        canvas.blit(img, x, y, scale, { mirror: row.mirror, ...(panel.tint ? { tint: panel.tint } : {}) });
      });
    });
  }
  // Game-scale strip (2×) on a stone-coloured ground: how the art reads in the diorama.
  canvas.fillRect(0, panelH, panelW * 3, stripH, GROUND);
  let x = pad;
  for (const row of rows) {
    for (const frame of row.frames) {
      canvas.blit(rasterizeFrame(def, frame), x, panelH + pad, 2, { mirror: row.mirror });
      x += def.width * 2 + 4;
      if (x > panelW * 3 - def.width * 2) break;
    }
  }
  return canvas;
}

/**
 * One image holding every sprite's first frame of each animation, flowed into
 * rows about `maxW` pixels wide: dark band above, light band below.
 */
function lineup(defs: readonly PixelArtDef[], scale: number, maxW = 1200): Canvas {
  const pad = Math.max(2, scale);
  const items = defs.flatMap((def) =>
    Object.values(def.frames)
      .map((f) => f[0])
      .filter((f) => f !== undefined)
      .map((f) => ({ def, f, w: def.width * scale + pad, h: def.height * scale + pad })),
  );
  const placed: { item: (typeof items)[number]; x: number; y: number }[] = [];
  let x = pad;
  let y = pad;
  let rowH = 0;
  let width = 0;
  for (const item of items) {
    if (x + item.w > maxW && x > pad) {
      x = pad;
      y += rowH;
      rowH = 0;
    }
    placed.push({ item, x, y });
    x += item.w;
    rowH = Math.max(rowH, item.h);
    width = Math.max(width, x + pad);
  }
  const bandH = y + rowH + pad;
  const canvas = new Canvas(width, bandH * 2, DARK);
  canvas.fillRect(0, bandH, width, bandH, LIGHT);
  for (const band of [0, bandH]) {
    for (const { item, x: px, y: py } of placed) {
      // Bottom-align each sprite in its row so ground lines agree.
      canvas.blit(rasterizeFrame(item.def, item.f), px, band + py, scale);
    }
  }
  return canvas;
}

const { values } = parseArgs({
  options: {
    sprite: { type: 'string' },
    scale: { type: 'string', default: '8' },
    out: { type: 'string', default: 'artifacts/sprites' },
    list: { type: 'boolean', default: false },
    terrain: { type: 'boolean', default: false },
    lineup: { type: 'boolean', default: false },
  },
});

const out = resolve(values.out ?? 'artifacts/sprites');
mkdirSync(out, { recursive: true });
const scale = Math.max(1, Math.min(16, Number(values.scale) || 8));

if (values.list) {
  for (const s of SPRITE_ART) console.log(`${s.id}  ${s.width}×${s.height}  ${Object.keys(s.frames).join(', ')}`);
  process.exit(0);
}

if (values.terrain) {
  const { renderTerrainSheet } = await import('./lib/terrainSheet.ts');
  const file = join(out, 'terrain.png');
  writeFileSync(file, renderTerrainSheet(scale).png());
  console.log(`wrote ${file}`);
  process.exit(0);
}

if (values.lineup) {
  const file = join(out, 'lineup.png');
  const defs = SPRITE_ART.filter((s) => !values.sprite || s.id.startsWith(values.sprite));
  writeFileSync(file, lineup(defs, scale).png());
  console.log(`wrote ${file}`);
  process.exit(0);
}

const chosen = values.sprite ? SPRITE_ART.filter((s) => s.id === values.sprite) : SPRITE_ART;
if (chosen.length === 0) {
  console.error(`unknown sprite ${values.sprite}; try --list`);
  process.exit(1);
}
let failed = false;
for (const def of chosen) {
  const problems = validatePixelArt(def);
  if (problems.length > 0) {
    failed = true;
    console.error(`${def.id}: ${problems.join('; ')}`);
    continue;
  }
  const file = join(out, `${def.id.replace('sprite.', '')}.png`);
  writeFileSync(file, sheet(def, scale).png());
  const rows = Object.entries(def.frames).map(([n, f]) => `${n}×${f.length}`);
  console.log(`wrote ${file}  (${rows.join(', ')}; each row then its mirror)`);
}
process.exit(failed ? 1 : 0);
