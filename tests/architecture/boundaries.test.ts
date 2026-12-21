/**
 * Architecture guard rails (docs/01 §2). Static scan of every source file:
 *  1. Layer import rules (core is a leaf; nothing imports ui except the app root).
 *  2. Per-layer npm allowlists (core/data import no packages at all).
 *  3. Determinism bans in core/data: no wall-clock, no Math.random, no DOM/IO,
 *     no transcendental Math in outcome code (escape hatch: `determinism-ok`).
 *  4. Perception Firewall leak scan (docs/01 §4.1): ui/engine/audio never touch
 *     hidden-truth fields, and only ui/bridge/selectors.ts calls perceive.ts.
 *     Since M3 that covers battles: no `.intent` (the truth behind a telegraph),
 *     no AI step or phantom budget, and no direct perceiveBattle calls.
 *     Since M8 the Heart Demon's audible phantom tell (`selectUncanny`) has one
 *     consumer, ui/audio.ts: the reversed bell, never anything visual.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const SRC = join(ROOT, 'src');

type Layer = 'core' | 'data' | 'engine' | 'audio' | 'ui' | 'app';

const ALLOWED_LAYER_IMPORTS: Record<Layer, readonly Layer[]> = {
  core: ['core'],
  data: ['core', 'data'],
  engine: ['core', 'engine'],
  audio: ['core', 'audio'],
  ui: ['core', 'data', 'engine', 'audio', 'ui'],
  app: ['core', 'data', 'engine', 'audio', 'ui', 'app'],
};

const ALLOWED_PACKAGES: Record<Layer, readonly string[]> = {
  core: [],
  data: [],
  engine: ['three', '@react-three/fiber', '@react-three/postprocessing', 'postprocessing', 'react'],
  audio: [],
  ui: ['react', 'react-dom', 'zustand'],
  app: ['react', 'react-dom'],
};

/** Hidden truth (docs/01 §4.1): presentation code must never read these fields. */
const FIREWALL_BANS: readonly [RegExp, string][] = [
  [/\.(flaws|falsified|falsifiedMerit|corrupted|appraisals)\b/, 'hidden-truth field'],
  [/\.intent\b/, 'a declared intent behind its telegraph'],
  [/\.(aiStep|phantomsLeft)\b/, 'enemy AI state'],
  // The Living Sect (docs/03 §5, M5): raw traces, bribes, pending sabotage, stock and rival internals.
  [/\.(traces|bribes|merchants|paranoia|sabotages|exposures|lastAction)\b/, 'rival or market hidden state'],
  [/\bworld\.sabotage\b/, 'sabotage waiting to land'],
];
const FIREWALL_LAYERS: ReadonlySet<Layer> = new Set(['ui', 'engine', 'audio']);
const SELECTORS = join(SRC, 'ui', 'bridge', 'selectors.ts');
/** The phantom tell's one consumer (docs/02 §10.4, M8): it reaches the score and nothing visual. */
const TELL_CONSUMER = join(SRC, 'ui', 'audio.ts');
const TELL_NAMES = /\b(selectUncanny|perceiveUncanny|UncannyTelegraph)\b/;

const DETERMINISM_BANS: readonly [RegExp, string][] = [
  [/\bMath\.random\b/, 'Math.random (use core/rng streams)'],
  [/\bDate\.now\b|\bnew Date\b/, 'wall-clock time'],
  [/\bperformance\.now\b/, 'performance.now'],
  // Lookbehind/lookahead skip member access (`x.window`) and property declarations (`window: …`).
  [/(?<![.\w$])(window|document|navigator|localStorage|sessionStorage)\b(?!\??\s*:)/, 'DOM/browser globals'],
  [/(?<![.\w$])(setTimeout|setInterval|requestAnimationFrame)\b(?!\??\s*:)/, 'timers'],
  [/(?<![.\w$])(AudioContext|fetch|process|require)\b(?!\??\s*:)/, 'IO / platform APIs'],
  [
    /\bMath\.(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|exp|expm1|log|log1p|log2|log10|pow|cbrt|hypot)\b/,
    'transcendental Math (not bit-identical across engines; use LUTs/fixed-point)',
  ],
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return walk(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

function layerOf(file: string): Layer {
  const rel = relative(SRC, file).split(sep);
  const top = rel[0] ?? '';
  if (rel.length === 1) return 'app';
  if (['core', 'data', 'engine', 'audio', 'ui'].includes(top)) return top as Layer;
  throw new Error(`unknown layer for ${file}`);
}

/** Resolve a relative import to a file path (handles directory → index.ts). */
function resolveImport(from: string, spec: string): string {
  const base = resolve(dirname(from), spec);
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`${relative(ROOT, from)}: cannot resolve import "${spec}"`);
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function importSpecifiers(src: string): string[] {
  const specs: string[] = [];
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?[^'";]*?\sfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const re of patterns) for (const m of src.matchAll(re)) if (m[1]) specs.push(m[1]);
  return specs;
}

function packageName(spec: string): string {
  if (spec.startsWith('@')) return spec.split('/').slice(0, 2).join('/');
  return spec.split('/')[0] ?? spec;
}

const files = walk(SRC);

describe('architecture boundaries', () => {
  it('finds source files in every layer', () => {
    const layers = new Set(files.map(layerOf));
    for (const l of ['core', 'data', 'engine', 'audio', 'ui', 'app'] as const) expect(layers.has(l)).toBe(true);
  });

  it('respects layer import rules and package allowlists', () => {
    const violations: string[] = [];
    for (const file of files) {
      const layer = layerOf(file);
      const src = stripComments(readFileSync(file, 'utf8'));
      for (const spec of importSpecifiers(src)) {
        const where = relative(ROOT, file);
        if (spec.startsWith('.')) {
          if (spec.endsWith('.css')) continue;
          const target = resolveImport(file, spec);
          if (!target.startsWith(SRC)) {
            violations.push(`${where}: imports outside src (${spec})`);
            continue;
          }
          const targetLayer = layerOf(target);
          if (!ALLOWED_LAYER_IMPORTS[layer].includes(targetLayer)) {
            violations.push(`${where}: ${layer} → ${targetLayer} via "${spec}"`);
          }
        } else if (!ALLOWED_PACKAGES[layer].includes(packageName(spec))) {
          violations.push(`${where}: ${layer} may not import package "${spec}"`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps core and data deterministic and platform-free', () => {
    const violations: string[] = [];
    for (const file of files) {
      const layer = layerOf(file);
      if (layer !== 'core' && layer !== 'data') continue;
      const lines = stripComments(readFileSync(file, 'utf8')).split('\n');
      lines.forEach((line, i) => {
        if (line.includes('determinism-ok')) return;
        for (const [re, label] of DETERMINISM_BANS) {
          if (re.test(line)) violations.push(`${relative(ROOT, file)}:${i + 1}: ${label}`);
        }
      });
    }
    expect(violations).toEqual([]);
  });

  it('schema files contain types and literal tuples only (no functions/classes)', () => {
    const schemaFiles = files.filter((f) => f.includes(`${sep}core${sep}schema${sep}`));
    expect(schemaFiles.length).toBeGreaterThan(5);
    for (const file of schemaFiles) {
      const src = stripComments(readFileSync(file, 'utf8'));
      // `class` alone is allowed as a property name (IntentDef.class); declarations are not.
      expect(src, relative(ROOT, file)).not.toMatch(/\bfunction\s*[\w(*]|^\s*(export\s+)?(abstract\s+)?class\s+\w+|=>\s*\{/m);
    }
  });

  it('presentation code reads hidden truth only through the Perception Firewall', () => {
    const violations: string[] = [];
    for (const file of files) {
      if (!FIREWALL_LAYERS.has(layerOf(file))) continue;
      const src = stripComments(readFileSync(file, 'utf8'));
      src.split('\n').forEach((line, i) => {
        for (const [re, label] of FIREWALL_BANS) if (re.test(line)) violations.push(`${relative(ROOT, file)}:${i + 1}: ${label}`);
      });
      // Value imports of perceive*.ts belong to the selectors module alone (type imports are fine),
      // whether by path or through the core barrel (perceive, perceiveBattle).
      const valueImport = /\bimport\s+(?!type\b)[^'";]*from\s*['"][^'"]*scrutiny\/perceive\w*(\.ts)?['"]/;
      const barrelImport = /\bimport\s+\{[^}]*(?<!type\s)\bperceive\w*\b[^}]*\}\s*from/;
      if (file !== SELECTORS && (valueImport.test(src) || barrelImport.test(src))) {
        violations.push(`${relative(ROOT, file)}: calls perceive.ts directly`);
      }
      if (file !== SELECTORS && file !== TELL_CONSUMER && TELL_NAMES.test(src)) {
        violations.push(`${relative(ROOT, file)}: reads the phantom tell (only ui/audio.ts may, for the reversed bell)`);
      }
    }
    expect(violations).toEqual([]);
  });
});
