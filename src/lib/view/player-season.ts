// One player's season as bars: his points in each game of his team, and the games it played
// without him. Read from the published team files; nothing is estimated. Display only.
// Tests: tests/player-season.test.ts.

import type { TeamPlayersFile } from "@/lib/season/player-stats";
import { formatShortDay } from "@/lib/utils/dates";
import { teamDisplay } from "@/lib/view/teams";

/** [ET date, opponent's team ID, 1 at home, points or null when he did not play] */
export type SeasonGame = readonly [etDate: string, opponentId: string, home: 0 | 1, points: number | null];

export type PlayerSeason = readonly SeasonGame[];

type Listing = { teamId: string; etDate: string };

/**
 * The games to draw, oldest first: every stored game his team played while he was with it.
 *
 * Nothing stored says when a player joined a team, so his listings do: a box score or an NBA
 * injury report that names him for a team. A traded player's games change team with his first
 * listing for the new one, and the old team's games after his last listing for it are not his.
 * Games before his first listing of the season count as missed, unless his team had already
 * played one that a stored report covers (`reportsFrom`) and which left him out: then he
 * had not joined it yet.
 */
export function playerSeason(athleteId: string, files: readonly TeamPlayersFile[], reportsFrom: string): PlayerSeason {
  const listings: Listing[] = [];
  const points = new Map<string, number>();
  for (const file of files) {
    const player = file.players.find((candidate) => candidate.athleteId === athleteId);
    if (!player) continue;
    for (const entry of player.log) {
      listings.push({ teamId: file.teamId, etDate: entry.etDate });
      if (entry.played) points.set(entry.gameId, entry.points);
    }
    for (const listing of player.injuries) listings.push({ teamId: file.teamId, etDate: listing.etDate });
  }
  if (listings.length === 0) return [];
  listings.sort((a, b) => a.etDate.localeCompare(b.etDate));

  /** His spells: a team, from his first listing for it to his last before another team's. */
  const spells: Array<{ teamId: string; from: string; to: string }> = [];
  for (const { teamId, etDate } of listings) {
    const last = spells[spells.length - 1];
    if (last?.teamId === teamId) last.to = etDate;
    else spells.push({ teamId, from: etDate, to: etDate });
  }
  const byTeam = new Map(files.map((file) => [file.teamId, file.games]));
  const first = spells[0];
  const joinedLater = (byTeam.get(first.teamId) ?? []).some((game) => game.etDate >= reportsFrom && game.etDate < first.from);
  if (!joinedLater) first.from = "";
  spells[spells.length - 1].to = "9999";

  const games = new Map<string, SeasonGame>();
  for (const { teamId, from, to } of spells) {
    for (const game of byTeam.get(teamId) ?? []) {
      if (game.etDate < from || game.etDate > to) continue;
      const scored = points.get(game.gameId) ?? null;
      // A day of a trade can list him for both teams; he plays for one of them at most.
      if (games.has(game.etDate) && scored === null) continue;
      games.set(game.etDate, [game.etDate, game.opponentId, game.home ? 1 : 0, scored]);
    }
  }
  return [...games.values()].sort((a, b) => a[0].localeCompare(b[0]));
}

// ---------------------------------------------------------------------------
// On the wire: a team's players at once, so one cached answer serves a whole roster. Each game
// is written once; a player is a flat list of [place in `games`, points, place, points ...].
// ---------------------------------------------------------------------------

const MISSED = -1;

export type PackedSeasons = { games: Array<[etDate: string, opponentId: string, home: 0 | 1]>; players: Record<string, number[]> };

export function packSeasons(seasons: ReadonlyMap<string, PlayerSeason>): PackedSeasons {
  const games: PackedSeasons["games"] = [];
  const places = new Map<string, number>();
  const players: PackedSeasons["players"] = {};
  for (const [athleteId, season] of seasons) {
    players[athleteId] = season.flatMap(([etDate, opponentId, home, points]) => {
      const key = `${etDate} ${opponentId} ${home}`;
      let place = places.get(key);
      if (place === undefined) {
        place = games.push([etDate, opponentId, home]) - 1;
        places.set(key, place);
      }
      return [place, points ?? MISSED];
    });
  }
  return { games, players };
}

/** The same back, or null when the answer is not what it should be: then the page says so instead of drawing it. */
export function unpackSeasons(value: unknown): Map<string, PlayerSeason> | null {
  const { games, players } = (value ?? {}) as Partial<PackedSeasons>;
  if (!Array.isArray(games) || typeof players !== "object" || players === null) return null;
  const known = games.every(
    (game) => Array.isArray(game) && /^\d{4}-\d{2}-\d{2}$/.test(String(game[0])) && typeof game[1] === "string" && (game[2] === 0 || game[2] === 1),
  );
  if (!known) return null;
  const seasons = new Map<string, PlayerSeason>();
  for (const [athleteId, flat] of Object.entries(players)) {
    if (!Array.isArray(flat) || flat.length % 2 !== 0) return null;
    const season: SeasonGame[] = [];
    for (let i = 0; i < flat.length; i += 2) {
      const game = games[flat[i]];
      const points = flat[i + 1];
      if (!game || !Number.isFinite(points)) return null;
      season.push([game[0], game[1], game[2], points === MISSED ? null : points]);
    }
    seasons.set(athleteId, season);
  }
  return seasons;
}

// ---------------------------------------------------------------------------
// Words and heights
// ---------------------------------------------------------------------------

export const playedCount = (season: PlayerSeason) => season.filter((game) => game[3] !== null).length;

const gamesText = (count: number) => `${count} ${count === 1 ? "game" : "games"}`;

/** "16 of 28 games", "28 games" when he played them all. */
export function seasonCount(season: PlayerSeason): string {
  const played = playedCount(season);
  return played === season.length ? gamesText(played) : `${played} of ${gamesText(season.length)}`;
}

/** "Dec 7 vs Pelicans". */
export function seasonGameName([etDate, opponentId, home]: SeasonGame): string {
  return `${formatShortDay(etDate)} ${home ? "vs" : "at"} ${teamDisplay(opponentId).shortName}`;
}

export function pointsText(points: number | null): string {
  if (points === null) return "did not play";
  return points === 1 ? "1 point" : `${points} points`;
}

/** The place of his best game, the first of equals; null when he has not played. */
export function bestGame(season: PlayerSeason): number | null {
  let best: number | null = null;
  season.forEach((game, i) => {
    if (game[3] !== null && (best === null || game[3] > (season[best][3] as number))) best = i;
  });
  return best;
}

/** "Most 47, Dec 7 vs Pelicans"; null when he has not played. */
export function bestText(season: PlayerSeason): string | null {
  const best = bestGame(season);
  return best === null ? null : `Most ${season[best][3]}, ${seasonGameName(season[best])}`;
}

/** The bars' full height stands for this many points, so a bench player's 9 do not tower. */
const LEAST_TOP = 20;

/** Each game's height, 0 to 1; null for one he missed. */
export function barHeights(season: PlayerSeason): Array<number | null> {
  const top = Math.max(LEAST_TOP, ...season.map((game) => game[3] ?? 0));
  return season.map((game) => (game[3] === null ? null : Math.max(0, game[3]) / top));
}

/** The first game of each month, for the axis of the wide chart. */
export function monthStarts(season: PlayerSeason): Array<{ at: number; month: string }> {
  const months: Array<{ at: number; month: string }> = [];
  season.forEach(([etDate], at) => {
    const month = formatShortDay(etDate).split(" ")[0];
    if (months[months.length - 1]?.month !== month) months.push({ at, month });
  });
  return months;
}
