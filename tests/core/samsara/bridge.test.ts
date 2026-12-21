/**
 * Run and Meta never mix (docs/06 §8.1, CLAUDE.md hard rules, docs/08 M7 gate):
 * `concludeRun` is the ONLY function anywhere in src/ whose parameters take both
 * a `RunSaveState` and a `ReincarnationMetaState`. `reduce` takes no meta, and
 * `createRun` takes the creation choices, never a run. The check scans every
 * parameter list of every source file under src/.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { reduce } from '../../../src/core/run/reduce';

const SRC = join(__dirname, '../../../src');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

interface Signature {
  readonly file: string;
  readonly name: string;
}

/** Source text with comments and string contents blanked (positions kept). */
function code(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length))
    .replace(/(['"`])(?:\\.|(?!\1)[^\\\n])*\1/g, (m) => `'${' '.repeat(Math.max(0, m.length - 2))}'`);
}

/**
 * Every balanced parameter list `( … )` annotated with both roots (`: RunSaveState`
 * and `: ReincarnationMetaState`), named by the identifier before it. TypeScript 7
 * ships no JS compiler API, so this is a small scanner rather than a parser.
 */
function bridges(file: string): Signature[] {
  const src = code(readFileSync(file, 'utf8'));
  const out: Signature[] = [];
  const stack: number[] = [];
  for (let i = 0; i < src.length; i++) {
    if (src[i] === '(') stack.push(i);
    else if (src[i] === ')') {
      const open = stack.pop();
      if (open === undefined) continue;
      const params = src.slice(open + 1, i);
      if (!/:\s*(?:Readonly<\s*)?RunSaveState\b/.test(params) || !/:\s*(?:Readonly<\s*)?ReincarnationMetaState\b/.test(params)) continue;
      const name = /([A-Za-z_$][\w$]*)\s*(?:<[^()]*>)?\s*(?:=\s*(?:async\s*)?)?$/.exec(src.slice(Math.max(0, open - 80), open))?.[1] ?? '<anonymous>';
      out.push({ file: file.slice(SRC.length + 1), name });
    }
  }
  return out;
}

describe('concludeRun is the sole bridge between a run and meta', () => {
  it('no other function in src/ takes both roots', () => {
    const found = sources(SRC).flatMap(bridges);
    expect(found).toEqual([{ file: 'core/samsara/conclude.ts', name: 'concludeRun' }]);
  });

  it('the scanner sees a bridge when one is written', () => {
    const probe = join(SRC, 'core/samsara/conclude.ts');
    expect(bridges(probe)).toHaveLength(1);
  });

  it('reduce takes (run, command, content): no meta', () => {
    expect(reduce.length).toBe(3);
    const text = readFileSync(join(SRC, 'core/run/reduce.ts'), 'utf8');
    expect(text).not.toMatch(/ReincarnationMetaState/);
  });
});
