/**
 * CLI: keep doc-embedded source mirrors in sync (runs on Node ≥22.18 type stripping).
 *   node tools/sync-doc-mirrors.ts          # rewrite drifted blocks from source
 *   node tools/sync-doc-mirrors.ts --check  # exit 1 on drift (CI / npm run verify)
 */
import { resolve } from 'node:path';
import { checkMirrors, collectMirrors, syncMirrors } from './lib/docMirrors.ts';

const root = resolve(import.meta.dirname, '..');
const checkOnly = process.argv.includes('--check');

if (checkOnly) {
  const problems = checkMirrors(root);
  const { blocks } = collectMirrors(root);
  if (problems.length > 0) {
    for (const p of problems) console.error(`✗ ${p.doc} → ${p.target}: ${p.problem}`);
    console.error(`\n${problems.length} mirror problem(s). Run: npm run docs:sync`);
    process.exit(1);
  }
  console.log(`✓ ${blocks.length} doc mirror block(s) in sync`);
} else {
  const changed = syncMirrors(root);
  console.log(changed.length ? `synced: ${changed.join(', ')}` : 'all doc mirrors already in sync');
}
