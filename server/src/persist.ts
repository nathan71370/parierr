// Games are kept in memory and copied to one JSON file, so a restart of the container in the
// middle of a party (a deploy, a reboot) does not lose the game.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { allGames, deleteGame, exportGames, importGames } from '../../shared/store.ts';

const DATA_DIR = process.env.DATA_DIR;
const FILE = DATA_DIR ? join(DATA_DIR, 'games.json') : null;
/** A game nobody touched for this long is forgotten. */
const MAX_AGE_MS = 48 * 3600 * 1000;

let timer: ReturnType<typeof setTimeout> | null = null;

export function loadGames(): number {
  if (!FILE) return 0;
  try {
    return importGames(JSON.parse(readFileSync(FILE, 'utf8')));
  } catch {
    return 0; // first start, or an unreadable file: start empty
  }
}

function writeNow(): void {
  if (!FILE || !DATA_DIR) return;
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    // Write beside, then swap: a crash never leaves half a file.
    writeFileSync(`${FILE}.tmp`, JSON.stringify(exportGames()));
    renameSync(`${FILE}.tmp`, FILE);
  } catch (e) {
    console.error('[paris-villa] could not save games:', (e as Error).message);
  }
}

/** Saves soon; calls made in a burst end up in one write. */
export function saveSoon(): void {
  if (!FILE || timer) return;
  timer = setTimeout(() => {
    timer = null;
    writeNow();
  }, 400);
}

export function saveNow(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  writeNow();
}

export function dropOldGames(now = Date.now()): number {
  let n = 0;
  for (const g of allGames()) {
    if (now - g.updatedAt > MAX_AGE_MS) {
      deleteGame(g.code);
      n += 1;
    }
  }
  if (n) saveSoon();
  return n;
}
