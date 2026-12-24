"use client";

import { useEffect, useReducer } from "react";
import { unpackSeasons, type PlayerSeason } from "@/lib/view/player-season";
import { teamDisplay } from "@/lib/view/teams";

/** The season the server printed with the page: the player shown above the map on arrival. */
export type SeasonSeed = { id: string; season: PlayerSeason } | null;

/** How long a team's answer serves this window; the CDN keeps it five minutes too. */
const KEEP = 5 * 60_000;
/** A failed request is not repeated sooner than this. */
const RETRY = 15_000;

type Answer = { at: number; seasons: Map<string, PlayerSeason> | null };

// One answer a team for the whole window: written in effects only, so never on the server.
const answers = new Map<string, Answer>();
const waiting = new Map<string, Promise<void>>();

const fresh = (answer: Answer | undefined) => answer !== undefined && Date.now() - answer.at < (answer.seasons ? KEEP : RETRY);

function request(teamId: string): Promise<void> {
  const running = waiting.get(teamId);
  if (running) return running;
  const asked = fetch(`/api/player-seasons/${teamDisplay(teamId).slug}`)
    .then(async (response) => (response.ok ? unpackSeasons(await response.json()) : null))
    .catch(() => null)
    .then((seasons) => {
      // A failure never takes away an older answer.
      if (seasons || !answers.get(teamId)?.seasons) answers.set(teamId, { at: Date.now(), seasons });
      waiting.delete(teamId);
    });
  waiting.set(teamId, asked);
  return asked;
}

/**
 * One player's season: undefined while it is on its way, null when it could not be loaded.
 * `rest` milliseconds pass before anything is asked for, so running the pointer over the map
 * asks for nothing.
 */
export function useSeason(id: string, teamId: string, seed: SeasonSeed, rest = 0): PlayerSeason | null | undefined {
  const [, arrived] = useReducer((count: number) => count + 1, 0);
  const seeded = seed?.id === id ? seed.season : undefined;

  useEffect(() => {
    if (seeded || fresh(answers.get(teamId))) return;
    let shown = true;
    const timer = window.setTimeout(() => {
      void request(teamId).then(() => {
        if (shown) arrived();
      });
    }, rest);
    return () => {
      shown = false;
      window.clearTimeout(timer);
    };
  }, [seeded, id, teamId, rest]);

  if (seeded) return seeded;
  const answer = answers.get(teamId);
  if (!answer) return undefined;
  return answer.seasons ? (answer.seasons.get(id) ?? []) : null;
}
