// Downloads the ESPN headshot (ranking.json's bio.headshot) of each player the 548 Top 20 page
// shows with a photograph (ranks 1 to 30), once: a file already under public/headshots/nba/
// is never fetched again. Each is resized to at most 480 px wide and stored as WebP,
// public/headshots/nba/{athleteId}.webp, under 60 KB. One request at a time, with a pause.
//
// WebP comes from sharp, which Next.js already depends on (no new dependency); it is loaded
// through Next's own resolution because the repository does not list it directly.
//
// Run: corepack pnpm exec tsx scripts/rankings/fetch-headshots.ts

import * as fs from "node:fs";
import { createRequire } from "node:module";
import * as path from "node:path";

type Sharp = (input: Buffer) => {
  resize: (options: { width: number; withoutEnlargement: boolean }) => ReturnType<Sharp>;
  webp: (options: { quality: number; effort: number }) => ReturnType<Sharp>;
  toBuffer: () => Promise<Buffer>;
};

const root = process.cwd();
const sharp = createRequire(require.resolve("next/package.json"))("sharp") as Sharp;
const outDir = path.join(root, "public", "headshots", "nba");
const ranking = JSON.parse(fs.readFileSync(path.join(root, "data", "rankings", "2026-12", "ranking.json"), "utf-8")) as {
  players: Array<{ rank: number; athleteId: string; name: string; bio: { headshot: string | null } }>;
};
const MAX_WIDTH = 480;
const MAX_BYTES = 60 * 1024;
const PAUSE_MS = 600;

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  for (const player of ranking.players.slice(0, 30)) {
    const file = path.join(outDir, `${player.athleteId}.webp`);
    if (fs.existsSync(file)) {
      console.log(`${player.rank} ${player.name}: kept`);
      continue;
    }
    if (!player.bio.headshot || !/^https:\/\/a\.espncdn\.com\//.test(player.bio.headshot)) {
      console.log(`${player.rank} ${player.name}: no ESPN headshot, the page shows initials`);
      continue;
    }
    const response = await fetch(player.bio.headshot, { headers: { "User-Agent": "548-top20-headshots" } });
    if (!response.ok) {
      console.log(`${player.rank} ${player.name}: HTTP ${response.status}, the page shows initials`);
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
      continue;
    }
    const source = Buffer.from(await response.arrayBuffer());
    let quality = 80;
    let output = await sharp(source).resize({ width: MAX_WIDTH, withoutEnlargement: true }).webp({ quality, effort: 6 }).toBuffer();
    while (output.length > MAX_BYTES && quality > 40) {
      quality -= 10;
      output = await sharp(source).resize({ width: MAX_WIDTH, withoutEnlargement: true }).webp({ quality, effort: 6 }).toBuffer();
    }
    if (output.length > MAX_BYTES) throw new Error(`${player.name}: ${output.length} bytes at quality ${quality}`);
    fs.writeFileSync(file, output);
    console.log(`${player.rank} ${player.name}: ${(output.length / 1024).toFixed(1)} KB (quality ${quality})`);
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
  }
}

void main();
