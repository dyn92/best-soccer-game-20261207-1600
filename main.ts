// Sunset Strikers — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ to /output and writes
// /output/dossier.json with the vendored make.fun library, exactly as the
// kit's starter does. Outside the grader, MAKEFUN_OUTPUT_DIR stands in
// for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError,
  GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes;
// the rest refuse an entry the scorer would refuse anyway.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(reportRefusals(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal report: every reason buildDossier would refuse, not just the first ----

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Walk `dir` and list every file with its path relative to `dir`. */
function walkFiles(dir: string, rel = ''): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  let entries;
  try {
    entries = readdirSync(rel === '' ? dir : join(dir, rel), { withFileTypes: true });
  } catch {
    return found;
  }
  for (const e of entries) {
    const path = rel === '' ? e.name : `${rel}/${e.name}`;
    const full = join(dir, path);
    if (e.isDirectory()) found.push(...walkFiles(dir, path));
    else if (e.isFile()) found.push({ path, bytes: lstatSync(full).size });
  }
  return found;
}

function countEntries(dir: string, rel = ''): number {
  let n = 0;
  let entries;
  try {
    entries = readdirSync(rel === '' ? dir : join(dir, rel), { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const e of entries) {
    n += 1;
    if (e.isDirectory()) n += countEntries(dir, rel === '' ? e.name : `${rel}/${e.name}`);
  }
  return n;
}

function reportRefusals(dir: string, caps: DossierCaps, err: Error): string {
  const lines: string[] = [];
  const gameDir = join(dir, 'game');
  if (!isDir(gameDir)) {
    lines.push('dossier: game/ is missing or not a directory');
  } else {
    const files = walkFiles(gameDir);
    const entries = countEntries(gameDir);
    if (entries > caps.game_max_files) {
      lines.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files)})`);
    }
    const total = files.reduce((s, f) => s + f.bytes, 0);
    if (total > caps.game_max_bytes) {
      lines.push(`dossier cap: game/'s files come to ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes)})`);
    }
    for (const f of files) {
      if (Buffer.byteLength(f.path) > caps.game_path_max_bytes) {
        lines.push(`dossier cap: game/${f.path} is a path of ${fmt(Buffer.byteLength(f.path))} bytes (max ${fmt(caps.game_path_max_bytes)})`);
      }
    }
    const index = files.find((f) => f.path === 'index.html');
    if (!index) lines.push('dossier: game/index.html is missing');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      lines.push(`dossier cap: game/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    lines.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) lines.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) {
      lines.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)})`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        lines.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const path = join(shotsDir, name);
      if (lstatSync(path).size > maxShotBytes) {
        lines.push(`dossier cap: screenshots/${name} is ${fmt(lstatSync(path).size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        lines.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  if (lines.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${lines.length === 1 ? '1 reason' : `${lines.length} reasons`}):`,
    ...lines.map((l) => `  ${l}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
