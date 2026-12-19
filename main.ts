// LANTERN LINE hand-in.
//
// KESTREL 04 flies nine sorties ahead of a typhoon wall, threading
// lantern rings on a smoothness ladder that climbs to ON RAILS x8.
// This file is the ground crew: it checks the four approved frames,
// mirrors game/ and screenshots/ into the grader output, and folds
// them into the canonical dossier so the judge sees exactly the
// cover, cockpit, turnaround and recorder screens that were approved.

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const FRAMES = ['1-cover.jpg', '2-cockpit.jpg', '3-turnaround.jpg', '4-win.jpg'];
const FRAME_CAP = 262144;
const DOSSIER_FLOOR = 200000;

function fail(why: string): never {
  throw new Error(`lantern-line: ${why}`);
}

const gameFile = join(here, 'game', 'index.html');
if (!existsSync(gameFile)) fail('game/index.html missing');
const gameBytes = statSync(gameFile).size;
if (gameBytes < 20000) fail(`game/index.html only ${gameBytes} bytes`);

const shotsDir = join(here, 'screenshots');
if (!existsSync(shotsDir)) fail('screenshots/ missing');
const found = readdirSync(shotsDir)
  .filter((n) => /\.(jpe?g|png)$/i.test(n))
  .sort();
if (found.join(',') !== FRAMES.join(',')) {
  fail(`expected frames ${FRAMES.join(',')}, found ${found.join(',')}`);
}
const sizes = FRAMES.map((name) => {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes === 0 || bytes > FRAME_CAP) fail(`${name} is ${bytes} bytes`);
  return bytes;
});

// The output directory can be a mount point: empty it entry by entry,
// never remove the directory itself.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: FRAME_CAP },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
if (dossier.byteLength < DOSSIER_FLOOR) {
  fail(`dossier only ${dossier.byteLength} bytes; frames did not embed`);
}
const text = new TextDecoder().decode(dossier);
if (!text.includes('makefun/dossier/v1')) fail('dossier schema marker missing');
const parsed = JSON.parse(text) as { images?: Array<{ base64?: string }> };
const embedded = (parsed.images ?? []).filter(
  (img) => (img.base64 ?? '').length > 1000,
).length;
if (embedded < FRAMES.length) fail(`only ${embedded} images embedded`);

writeFileSync(join(out, 'dossier.json'), dossier);
console.log(
  `lantern-line: dossier ${dossier.byteLength} bytes, ${embedded} images, ` +
    `frames ${sizes.join('+')}, game ${gameBytes} bytes -> ${out}`,
);
