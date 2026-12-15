// Weighted minutes and the reference pool of criteria v1. Pure.

import type { Criteria } from "@/lib/rankings/criteria";
import { evidenceWeight } from "@/lib/rankings/evidence";
import type { InhousePlayer, Phase } from "@/lib/rankings/types";

const PHASES: readonly Phase[] = ["regular", "playoff"];

/**
 * Σ recency × minutes over his season phases, a playoff minute counted `playoffMinuteFactor`
 * times. Playoff minutes come from `playoffMinutes` (Basketball Reference) when given.
 */
export function weightedMinutes(
  player: Pick<InhousePlayer, "seasons"> & Partial<Pick<InhousePlayer, "playoffMinutes">>,
  criteria: Pick<Criteria, "recency" | "playoffMinuteFactor">,
): number {
  let total = 0;
  const seasons = new Set([...Object.keys(player.seasons), ...Object.keys(player.playoffMinutes ?? {})]);
  for (const season of seasons) {
    for (const phase of PHASES) {
      const minutes = phase === "playoff" && player.playoffMinutes?.[season] !== undefined ? player.playoffMinutes[season] : player.seasons[season]?.[phase]?.minutes;
      if (!minutes) continue;
      total += evidenceWeight({ recency: criteria.recency, season: Number(season), phase, minutes, playoffFactor: criteria.playoffMinuteFactor });
    }
  }
  return total;
}

/**
 * The reference pool: each current team's top `perTeam` players by weighted minutes (ties
 * break by athlete ID). Returns the pooled athlete IDs.
 */
export function referencePool(
  players: ReadonlyArray<Pick<InhousePlayer, "athleteId" | "teamId" | "seasons"> & Partial<Pick<InhousePlayer, "playoffMinutes">>>,
  criteria: Pick<Criteria, "recency" | "playoffMinuteFactor" | "pool">,
): Set<string> {
  const byTeam = new Map<string, Array<{ athleteId: string; minutes: number }>>();
  for (const player of players) {
    const list = byTeam.get(player.teamId) ?? [];
    list.push({ athleteId: player.athleteId, minutes: weightedMinutes(player, criteria) });
    byTeam.set(player.teamId, list);
  }
  const pool = new Set<string>();
  for (const list of byTeam.values()) {
    list.sort((a, b) => b.minutes - a.minutes || (a.athleteId < b.athleteId ? -1 : 1));
    for (const entry of list.slice(0, criteria.pool.perTeam)) pool.add(entry.athleteId);
  }
  return pool;
}
