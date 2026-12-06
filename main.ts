// DEAD SIGNAL entry program (Node 22, standard library only).
//
// The game is the game/ folder beside this file: plain static files a
// desktop browser loads offline (game/index.html plus its ES modules,
// no library, no network request). Five worlds, five fragments, one dead
// fleet: chart the system, land on each world, then deploy the surface
// rover to triangulate its buried fragment beacon before the battery
// runs dry. This program hands the entry in: it copies game/ and
// screenshots/ to /output and writes /output/dossier.json with
// buildDossier from the vendored make.fun library, so the dossier the
// judge reads is exactly what the scorer rebuilds from the same files.
//
// Run it locally the same way the grader does:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game locally with `node serve.ts`, then open the printed URL.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps for this bounty: screenshots at most 4 files of
// 256 KiB, game/ at most 993 entries and 48 MiB, paths at most 1000
// bytes. Passing them here makes a local run refuse exactly what the
// scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // Name the cap that refused, when one did, so a local run points at
  // the exact file class to shrink instead of a bare failure.
  const limit = err.limit ? ` [cap: ${err.limit}]` : '';
  console.error(`main.ts: no dossier.json written${limit}: ${err.message}`);
  console.error('Check screenshots/ (1-chart, 2-title, 3-descent, 4-rover; each at most 256 KiB) and game/ (at most 993 entries, 48 MiB).');
  process.exitCode = 1;
}
