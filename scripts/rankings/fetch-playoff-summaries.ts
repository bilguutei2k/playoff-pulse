// Downloads ESPN game summaries for the finished playoff games of 2023-24 to 2025-26 into
// a scratch folder outside the repo (default /Users/bilguutei/dev/548-top20/out/summaries),
// trimmed to the keys the 548 score reads. The committed season files hold playoff
// minutes only, so the Top 20's playoff box lines and stints are rebuilt from these by
// scripts/rankings/build-playoff-games.ts. Restartable: a game already on disk is skipped.
//
// ESPN's feeds are unofficial and unlicensed for our purposes; fetch gently, one at a time.
//
// Run: corepack pnpm exec tsx scripts/rankings/fetch-playoff-summaries.ts [outDirectory]

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { loadSeasonGames } from "../live/game-store";

const SEASONS = [2024, 2025, 2026];
const ATTEMPTS = 5;
const KEPT_KEYS = ["boxscore", "plays", "header", "gameInfo"] as const;
const SUMMARY_URL = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=";
const outDirectory = process.argv[2] ?? "/Users/bilguutei/dev/548-top20/out/summaries";

const pause = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function fetchSummary(gameId: string): Promise<Record<string, unknown>> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(`${SUMMARY_URL}${gameId}`, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (data backfill)" } });
      if (response.ok) {
        const payload = (await response.json()) as Record<string, unknown>;
        const kept: Record<string, unknown> = {};
        for (const key of KEPT_KEYS) if (payload[key] !== undefined) kept[key] = payload[key];
        return kept;
      }
      lastError = new Error(`HTTP ${response.status}`);
      if (response.status === 429 || response.status === 403) await pause(30_000 * attempt);
    } catch (error) {
      lastError = error;
    }
    await pause(1500 * attempt);
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function main(): Promise<void> {
  const failed: string[] = [];
  for (const season of SEASONS) {
    const games = loadSeasonGames(season).filter((game) => game.status === "final" && game.kind === "playoff");
    let fetched = 0;
    for (const game of games) {
      const file = path.join(outDirectory, String(season), `${game.id}.json.gz`);
      if (fs.existsSync(file)) continue;
      try {
        const kept = await fetchSummary(game.id);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(`${file}.tmp`, zlib.gzipSync(Buffer.from(JSON.stringify(kept), "utf-8")));
        fs.renameSync(`${file}.tmp`, file);
        fetched += 1;
      } catch (error) {
        failed.push(`${season}/${game.id}: ${(error as Error).message}`);
      }
      await pause(400);
    }
    console.log(`[playoff summaries] ${season}: ${games.length} final playoff games, fetched ${fetched}`);
  }
  if (failed.length > 0) {
    console.log(`[playoff summaries] failed: ${failed.join("; ")}`);
    process.exitCode = 1;
  }
}

void main();
