// BARISAN REMBULAN — hand-in program for the turn-based tactics bounty.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with the kit library's buildDossier.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The output directory itself is a mount point in the grader and must never
// be deleted; only its known contents are cleared before a fresh copy.
mkdirSync(outDir, { recursive: true });
for (const name of ['game', 'screenshots', 'dossier.json']) {
  const target = join(outDir, name);
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
}

for (const name of ['game', 'screenshots']) {
  const source = join(repoDir, name);
  if (!existsSync(source)) throw new Error(`missing ${name}/ in repository`);
  cpSync(source, join(outDir, name), { recursive: true });
  const entries = readdirSync(join(outDir, name), { recursive: true });
  console.log(`copied ${name}/ (${entries.length} entries)`);
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`wrote dossier.json (${dossier.length} bytes)`);
