// v2m's numbers on the player index (docs/live/registration-v2m.md, "Wiring as built"): each
// player's expected minutes and impact under v2m, for the one labelled "In testing (v2m)" line on
// player pages. Display only: never a seal input, never "548 impact", never on any other page.
//
// One function computes them, from the files on disk, and both the job and `verify:live` call
// it: the job after it has written the games, box scores and report days, so the two read the
// same bytes and the verify step can never reject what the job wrote (the lesson of PR #38).
// It is the published replay (`replayFullStrength` over every final game from 2004-05, with the
// box scores and report days the job stores), run once with v2m's engine and parameters.

import * as fs from "node:fs";
import * as path from "node:path";
import { expectedMinutesOf, lostValue, v2ExpectedMinutesOf } from "../../../src/lib/season/injury-model-v2m";
import { replayFullStrength, type AvailabilitySource } from "../../../src/lib/season/live-injury-v2m";
import type { LiveReportDay } from "../../../src/lib/season/live-reports";
import { seasonLabel } from "../../../src/lib/season/formats";
import { V2M_MODEL_VERSION } from "../../../src/lib/season/params-v2m";
import { V2M_MODEL } from "../../../src/lib/season/params-v2m-live";
import type { InTestingNumbers, PlayerIndexFile } from "../../../src/lib/season/player-stats";
import type { SeasonGame } from "../../../src/lib/season/types";
import { compareGames, LIVE_DIRECTORY, loadHistory, loadSeasonGames } from "../game-store";
import { loadLiveAvailability, loadLiveBoxScores } from "../live-availability";

/** v2m's numbers for one player, and v2's expected minutes from the same book (a cross-check). */
export type InTestingPlayer = InTestingNumbers & { v2ExpectedMinutes: number };

const one = (value: number) => Number(value.toFixed(1));
const three = (value: number) => Number(value.toFixed(3));

/**
 * Every player in v2m's book after replaying `games` (chronological, every season): v2m's
 * expected minutes (one decimal) and impact (beta times v2m's lost value, three decimals, as
 * "548 impact" is rounded), and v2's expected minutes kept in the same book. Pure.
 */
export function inTestingNumbers(games: readonly SeasonGame[], source: AvailabilitySource): Map<string, InTestingPlayer> {
  const { book } = replayFullStrength(games, V2M_MODEL, source).tracker;
  const out = new Map<string, InTestingPlayer>();
  for (const athleteId of [...book.keys()].sort()) {
    out.set(athleteId, {
      expectedMinutes: one(expectedMinutesOf(book, athleteId, V2M_MODEL.injury)),
      impact: three(V2M_MODEL.injury.beta * lostValue(book, athleteId, V2M_MODEL.injury)),
      v2ExpectedMinutes: one(v2ExpectedMinutesOf(book, athleteId)),
    });
  }
  return out;
}

/** Every stored report day of a season under data/live, by ET date. */
function readReportDays(label: string): Map<string, LiveReportDay> {
  const directory = path.join(LIVE_DIRECTORY, "reports", label);
  const days = new Map<string, LiveReportDay>();
  if (!fs.existsSync(directory)) return days;
  for (const file of fs.readdirSync(directory).sort()) {
    if (!file.endsWith(".json")) continue;
    const day = JSON.parse(fs.readFileSync(path.join(directory, file), "utf-8")) as LiveReportDay;
    days.set(day.etDate, day);
  }
  return days;
}

/**
 * `inTestingNumbers` on the files under data/live (the working directory's), read exactly as
 * the job's published replay reads them: every earlier season's games, the live season's games,
 * its box scores and its report days.
 */
export function inTestingFromDisk(season: number): Map<string, InTestingPlayer> {
  const reportDays = readReportDays(seasonLabel(season));
  const history = loadHistory(season - 1).sort(compareGames);
  const seasonGames = loadSeasonGames(season).sort(compareGames);
  const live = loadLiveAvailability(season, loadLiveBoxScores(season), seasonGames, (etDate) => reportDays.get(etDate) ?? null);
  return inTestingNumbers([...history, ...seasonGames], live.source);
}

/** The `inTesting` value an index entry must carry for this player: null when v2m has no record of him. */
export function inTestingOf(numbers: ReadonlyMap<string, InTestingPlayer>, athleteId: string): InTestingNumbers | null {
  const found = numbers.get(athleteId);
  return found ? { expectedMinutes: found.expectedMinutes, impact: found.impact } : null;
}

/**
 * Problems with an index's in-testing keys against v2m's numbers: the model must be v2m's,
 * every entry must carry exactly its numbers (null when v2m has no record of him), and the
 * published expected minutes, where the index has them, must equal v2's minutes in the same
 * book (they come from v2's own replay; equal by construction, so a difference means the two
 * replays read different inputs). The job runs this before it publishes the keys, and
 * `verify:live` runs it on what was published.
 */
export function inTestingProblems(index: PlayerIndexFile, numbers: ReadonlyMap<string, InTestingPlayer>): string[] {
  const problems: string[] = [];
  if (index.inTestingModel !== V2M_MODEL_VERSION) problems.push(`the player index's model in testing is ${String(index.inTestingModel)}, not ${V2M_MODEL_VERSION}`);
  for (const player of index.players) {
    const expected = inTestingOf(numbers, player.athleteId);
    const actual = player.inTesting;
    if (
      actual === undefined ||
      (expected === null ? actual !== null : actual === null || actual.expectedMinutes !== expected.expectedMinutes || actual.impact !== expected.impact)
    ) {
      if (problems.length < 20) problems.push(`${player.name} (${player.athleteId}): in testing ${JSON.stringify(actual)}, v2m gives ${JSON.stringify(expected)}`);
      continue;
    }
    if (player.expectedMinutes !== undefined) {
      const v2 = numbers.get(player.athleteId)?.v2ExpectedMinutes ?? null;
      if (player.expectedMinutes !== v2 && problems.length < 20) {
        problems.push(`${player.name} (${player.athleteId}): published expected minutes ${String(player.expectedMinutes)}, v2's in v2m's book ${String(v2)}`);
      }
    }
    if (expected !== null && !(expected.expectedMinutes >= 0 && expected.impact >= 0)) {
      problems.push(`${player.name} (${player.athleteId}): v2m's numbers must not be negative`);
    }
  }
  return problems;
}
