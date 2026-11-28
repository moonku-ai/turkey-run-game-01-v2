// main.ts — hands the game in (Node 22, standard library only).
//
// What it does, in order:
//   1. Resolves the hand-in directory: /output in the grader, or
//      MAKEFUN_OUTPUT_DIR anywhere else.
//   2. Copies the whole game/ folder and the screenshots/ folder into it.
//   3. Writes dossier.json there with the vendored make.fun library, so the
//      judge reads exactly the files the browser plays.
//
// Nothing is installed, nothing is fetched, nothing leaves the repository:
// the game is plain static files (game/index.html + ES modules + .ogg SFX)
// that a desktop browser loads with the network off.
import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function copyDirInto(src, dest) {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
}

function checkShots(dir) {
  const shots = readdirSync(dir)
    .filter((n) => !n.startsWith('.'))
    .map((n) => ({ name: n, bytes: statSync(join(dir, n)).size }))
    .sort((a, b) => a.name.localeCompare(b.name));
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`screenshots/: expected 3-4 images, found ${shots.length}`);
  }
  for (const s of shots) {
    if (s.bytes > 262144) throw new Error(`screenshots/${s.name} is ${s.bytes} bytes (max 262144)`);
  }
  return shots.map((s) => s.name);
}

mkdirSync(outDir, { recursive: true });
copyDirInto(join(repoRoot, 'game'), join(outDir, 'game'));

const shotDir = join(repoRoot, 'screenshots');
const shotNames = checkShots(shotDir);
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
for (const name of shotNames) {
  cpSync(join(shotDir, name), join(outDir, 'screenshots', name));
}

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

const gameBytes = readdirSync(join(outDir, 'game'), { recursive: true }).length;
console.log(`hand-in ready: ${gameBytes} game entries, shots [${shotNames.join(', ')}], dossier ${dossier.length} bytes -> ${outDir}`);
