// BARISAN REMBULAN — hand-in program for the turn-based tactics bounty.
// Copies game/ and screenshots/ from this repository into the output
// directory and writes dossier.json with the kit library's buildDossier.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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

// Verify the copied tree against the gate's caps before building the
// dossier, so a bad hand-in fails here with a plain reason, not on site.
const indexPath = join(outDir, 'game', 'index.html');
if (!existsSync(indexPath)) throw new Error('game/index.html missing from output');
const indexHtml = readFileSync(indexPath, 'utf8');
for (const match of indexHtml.matchAll(/(?:src|href)="([^"]+)"/g)) {
  const ref = match[1];
  if (ref.startsWith('data:') || ref.startsWith('#')) continue;
  if (/^[a-z]+:/i.test(ref)) throw new Error(`network reference in index.html: ${ref}`);
  if (!existsSync(join(outDir, 'game', ref))) {
    throw new Error(`index.html references missing file: ${ref}`);
  }
}
const shots = readdirSync(join(outDir, 'screenshots'))
  .filter((name) => !name.startsWith('.'))
  .sort();
if (shots.length < 3 || shots.length > 4) {
  throw new Error(`screenshots/ must hold 3-4 images, found ${shots.length}`);
}
for (const name of shots) {
  const path = join(outDir, 'screenshots', name);
  const size = statSync(path).size;
  if (size > 256 * 1024) throw new Error(`screenshot ${name} is ${size} bytes, over the 256 KiB cap`);
  const head = readFileSync(path).subarray(0, 4);
  const isJpeg = head[0] === 0xff && head[1] === 0xd8;
  const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  if (!isJpeg && !isPng) throw new Error(`screenshot ${name} is neither JPEG nor PNG`);
  console.log(`screenshot ${name} (${size} bytes)`);
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
});
if (dossier.length > 1536 * 1024) {
  throw new Error(`dossier.json is ${dossier.length} bytes, over the 1.5 MiB cap`);
}
writeFileSync(join(outDir, 'dossier.json'), dossier);
const digest = createHash('sha256').update(dossier).digest('hex');
console.log(`wrote dossier.json (${dossier.length} bytes, sha256 ${digest})`);
