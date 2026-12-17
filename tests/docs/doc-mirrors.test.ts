/**
 * Docs ⇄ code consistency (docs/01 §7.5):
 *  - every mirrored block in /docs equals its source file;
 *  - every schema file is mirrored somewhere (no undocumented schema);
 *  - every docs/*.md listed in the module index exists.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkMirrors, collectMirrors } from '../../tools/lib/docMirrors.ts';

const ROOT = resolve(__dirname, '../..');

describe('doc mirrors', () => {
  it('all mirrored blocks match their source files', () => {
    expect(checkMirrors(ROOT)).toEqual([]);
  });

  it('every schema file is mirrored in the docs', () => {
    const { blocks } = collectMirrors(ROOT);
    const mirrored = new Set(blocks.map((b) => b.target));
    const schemaFiles = readdirSync(join(ROOT, 'src/core/schema'))
      .filter((f) => f.endsWith('.ts'))
      .map((f) => `src/core/schema/${f}`);
    const required = [...schemaFiles, 'src/engine/assets/schema.ts'];
    expect(required.filter((f) => !mirrored.has(f))).toEqual([]);
  });

  it('module index links resolve', () => {
    const readme = readFileSync(join(ROOT, 'docs/README.md'), 'utf8');
    const links = [...readme.matchAll(/\]\((\.\/)?([0-9]{2}-[a-z0-9-]+\.md)\)/g)].map((m) => m[2]!);
    expect(links.length).toBeGreaterThanOrEqual(8);
    for (const l of links) expect(existsSync(join(ROOT, 'docs', l)), l).toBe(true);
  });
});
