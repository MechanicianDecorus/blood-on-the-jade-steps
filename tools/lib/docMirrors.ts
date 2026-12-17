/**
 * Doc mirrors: a doc embeds a source file verbatim as
 *
 *   <!-- mirror: src/core/schema/primitives.ts -->
 *   ```ts
 *   …exact file content…
 *   ```
 *
 * `npm run docs:sync` rewrites every mirrored block from its file;
 * `npm run docs:check` (and tests/docs) fails if any block drifted.
 * The source file is the truth; the doc is the readable spec around it.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MARKER = /<!--\s*mirror:\s*(\S+)\s*-->\s*\n```([a-z]*)\n/g;
const FENCE_END = '\n```';

export interface MirrorBlock {
  readonly doc: string;
  readonly target: string;
  /** Offsets of the block body inside the doc text. */
  readonly bodyStart: number;
  readonly bodyEnd: number;
  readonly body: string;
}

export interface MirrorProblem {
  readonly doc: string;
  readonly target: string;
  readonly problem: 'missing-file' | 'drift' | 'unterminated';
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n+$/, '');
}

export function findMirrors(doc: string, text: string): MirrorBlock[] | MirrorProblem {
  const blocks: MirrorBlock[] = [];
  for (const m of text.matchAll(MARKER)) {
    const target = m[1] ?? '';
    const bodyStart = (m.index ?? 0) + m[0].length;
    const end = text.indexOf(FENCE_END, bodyStart - 1);
    if (end < 0) return { doc, target, problem: 'unterminated' };
    blocks.push({ doc, target, bodyStart, bodyEnd: end, body: text.slice(bodyStart, end) });
  }
  return blocks;
}

export function listDocs(root: string): string[] {
  const dir = join(root, 'docs');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => join('docs', f));
}

export function collectMirrors(root: string): { blocks: MirrorBlock[]; problems: MirrorProblem[] } {
  const blocks: MirrorBlock[] = [];
  const problems: MirrorProblem[] = [];
  for (const doc of listDocs(root)) {
    const found = findMirrors(doc, readFileSync(join(root, doc), 'utf8'));
    if (Array.isArray(found)) blocks.push(...found);
    else problems.push(found);
  }
  return { blocks, problems };
}

export function checkMirrors(root: string): MirrorProblem[] {
  const { blocks, problems } = collectMirrors(root);
  for (const b of blocks) {
    const file = join(root, b.target);
    if (!existsSync(file)) {
      problems.push({ doc: b.doc, target: b.target, problem: 'missing-file' });
      continue;
    }
    if (normalize(readFileSync(file, 'utf8')) !== normalize(b.body)) {
      problems.push({ doc: b.doc, target: b.target, problem: 'drift' });
    }
  }
  return problems;
}

/** Rewrites drifted blocks from their source files. Returns the docs changed. */
export function syncMirrors(root: string): string[] {
  const changed: string[] = [];
  for (const doc of listDocs(root)) {
    const path = join(root, doc);
    const text = readFileSync(path, 'utf8');
    const found = findMirrors(doc, text);
    if (!Array.isArray(found)) throw new Error(`${doc}: unterminated mirror block for ${found.target}`);
    let out = text;
    // Replace from the end so earlier offsets stay valid.
    for (const b of [...found].reverse()) {
      const file = join(root, b.target);
      if (!existsSync(file)) throw new Error(`${doc}: mirror target ${b.target} does not exist`);
      const content = normalize(readFileSync(file, 'utf8'));
      if (content.includes('```')) throw new Error(`${b.target} contains a code fence; cannot mirror`);
      out = out.slice(0, b.bodyStart) + content + out.slice(b.bodyEnd);
    }
    if (out !== text) {
      writeFileSync(path, out);
      changed.push(doc);
    }
  }
  return changed;
}
