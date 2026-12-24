// The play-by-play of a game under way, or of one that finished minutes ago and the job has not
// stored yet, read from ESPN when a page asks for its chart. Server only.
//
// ESPN has no endpoint with the scoring plays alone. The game summary the job also reads is the
// lightest that has them (measured 2026-12-23 on a finished game: 43 KB on the wire, 448 KB of
// JSON, 0.2 to 0.7 s; the core API's play list is 45 KB and 937 KB, the play-by-play page's data
// 47 KB and 443 KB), so only what the chart needs is kept, a few KB a game.
//
// It is kept in the server instance's memory, one request per game however many readers ask, and
// deliberately not in Next's data cache: an entry there past its time is still served while it is
// refreshed behind the reader, so after a quiet spell a live game's first reader would get a line
// from whenever the last one came. Nothing here throws or holds a page: a request that is slow or
// fails gives null, and is not tried again for a moment.

import { parseScoringFeed, storedFlowFromSummary, type ScoringFeed } from "@/lib/live-data/espn-flow";
import type { StoredFlowGame } from "@/lib/season/game-flow-store";

const SUMMARY = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary";
export const LIVE_PLAYS_TIMEOUT_MS = 2_500;
/** How long a live game's plays are reused; a refused final is asked for again as soon. */
const LIVE_TTL_MS = 30_000;
/** A finished game's audited plays do not change; the job stores them within minutes anyway. */
const FINAL_TTL_MS = 60 * 60_000;
const FAILURE_TTL_MS = 15_000;
const KEPT_GAMES = 64;

type Entry = { until: number; value: Promise<unknown> };
const kept = new Map<string, Entry>();

/** One load per key until its time runs out; the loader says how long its value lasts. Never rejects. */
function keep<T>(key: string, load: () => Promise<{ value: T; ttlMs: number }>): Promise<T | null> {
  const now = Date.now();
  const hit = kept.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T | null>;
  const entry: Entry = {
    // While the request runs; replaced by the value's own time when it ends.
    until: now + LIVE_PLAYS_TIMEOUT_MS + FAILURE_TTL_MS,
    value: load().then(
      ({ value, ttlMs }) => {
        entry.until = Date.now() + ttlMs;
        return value;
      },
      (error) => {
        entry.until = Date.now() + FAILURE_TTL_MS;
        console.error(`[flow] plays of ${key} unavailable:`, error instanceof Error ? error.message : String(error));
        return null;
      },
    ),
  };
  kept.delete(key);
  kept.set(key, entry);
  while (kept.size > KEPT_GAMES) kept.delete(kept.keys().next().value as string);
  return entry.value as Promise<T | null>;
}

async function fetchSummary(gameId: string): Promise<unknown> {
  const response = await fetch(`${SUMMARY}?event=${encodeURIComponent(gameId)}`, {
    headers: { accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(LIVE_PLAYS_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

type Teams = { id: string; homeId: string; awayId: string };

/** The scoring plays of a game under way, at most 30 seconds old, or null. Never throws. */
export function getLivePlays(game: Teams): Promise<ScoringFeed | null> {
  return keep(`live:${game.id}`, async () => ({ value: parseScoringFeed(await fetchSummary(game.id), game), ttlMs: LIVE_TTL_MS }));
}

/**
 * A finished game's changes of score, read and audited exactly as the job does, or null while
 * ESPN's plays do not add up to the final yet. Never throws.
 */
export function getFinishedPlays(game: Teams & { homeScore: number; awayScore: number }): Promise<StoredFlowGame | null> {
  return keep(`final:${game.id}:${game.awayScore}-${game.homeScore}`, async () => {
    const stored = storedFlowFromSummary(await fetchSummary(game.id), game);
    return stored.source === "plays" ? { value: stored, ttlMs: FINAL_TTL_MS } : { value: null, ttlMs: LIVE_TTL_MS };
  });
}
