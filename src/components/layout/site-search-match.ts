// Matching and ranking for the masthead's finder (SiteSearch.tsx). Pure, no React; tests in
// tests/site-search.test.ts. Display only: no forecast data passes through here.
//
// Text is folded before comparing: accents dropped ("Jokić" matches "jokic"), case
// ignored, periods and apostrophes removed ("pj" matches "P.J.", "deaaron" matches
// "De'Aaron"), and any other punctuation read as a space ("gilgeous alexander" matches
// "Gilgeous-Alexander"). A match is ranked by where it falls, its tier:
//   0 the whole text, 1 its start, 2 the start of a later word, 3 inside a word (two or
//   more characters typed), 4 every typed word starts some word of the text, in any order.
// `find` puts teams, games, players and pages in one list by tier, in that order within a tier.

import { SEASON_TEAMS } from "@/lib/season/teams";
import { teamDisplay, teamHref } from "@/lib/view/teams";

/** Letters NFD does not split into a base letter and a mark. */
const SPECIAL: Record<string, string> = { ø: "o", ł: "l", đ: "d", æ: "ae", œ: "oe", ß: "ss", ı: "i", þ: "th" };

function foldChar(ch: string): string {
  const lower = ch.toLowerCase();
  if (SPECIAL[lower]) return SPECIAL[lower];
  const base = lower.normalize("NFD").replace(/\p{M}/gu, "");
  if (/^[.'’‘`ʼ]$/.test(base)) return "";
  return /^[a-z0-9]+$/.test(base) ? base : " ";
}

/** Folds text for matching (see the file comment): lower-case a-z, 0-9 and single spaces, trimmed. */
export function fold(source: string): string {
  return [...source].map(foldChar).join("").replace(/ +/g, " ").trim();
}

/** The tier at which `query` (already folded, non-empty) matches `text` (folded), or null when it does not. */
export function matchTier(text: string, query: string): number | null {
  if (!query || !text) return null;
  if (text === query) return 0;
  if (text.startsWith(query)) return 1;
  if (text.includes(` ${query}`)) return 2;
  if (query.length >= 2 && text.includes(query)) return 3;
  const tokens = query.split(" ");
  if (tokens.length > 1) {
    const words = text.split(" ");
    if (tokens.every((token) => words.some((word) => word.startsWith(token)))) return 4;
  }
  return null;
}

function bestTier(texts: readonly string[], query: string): number | null {
  let best: number | null = null;
  for (const text of texts) {
    const tier = matchTier(text, query);
    if (tier !== null && (best === null || tier < best)) best = tier;
  }
  return best;
}

// ---------------------------------------------------------------------------------------

export type SearchTeam = {
  id: string;
  /** "Oklahoma City Thunder". */
  name: string;
  /** "Thunder". */
  shortName: string;
  code: string;
  href: string;
  /** Other strings that find the team: city, nickname, ESPN slug, common short names. */
  keys: string[];
};

export type SearchPlayer = {
  /** ESPN athlete ID. */
  id: string;
  name: string;
  /** ESPN team ID of his latest stored game. */
  team: string;
  /** Points a game this season; null before his first. */
  points: number | null;
};

/** A game of today's slate, or of the next game day when today's is over or empty. */
export type SearchGame = {
  id: string;
  awayId: string;
  homeId: string;
  tipUtc: string;
  etDate: string;
  state: "live" | "next" | "final";
  awayScore: number | null;
  homeScore: number | null;
  /** ESPN's clock for a live game: "4:12 - 3rd", "Halftime". */
  detail: string;
};

export type SearchPage = { name: string; href: string; keys?: string[] };

export type PreparedTeam = { team: SearchTeam; keys: string[]; code: string };
export type PreparedPlayer = { player: SearchPlayer; name: string };

/** Familiar names a city, nickname or tricode does not cover, by ESPN team ID. */
export const TEAM_ALIASES: Record<string, string[]> = {
  "5": ["cavs"],
  "6": ["mavs"],
  "9": ["dubs"],
  "12": ["los angeles clippers"],
  "13": ["la lakers"],
  "16": ["wolves", "t wolves"],
  "20": ["sixers", "philly"],
  "22": ["blazers"],
};

/** The 30 teams as the finder searches them. */
export function searchTeamList(): SearchTeam[] {
  return SEASON_TEAMS.map((row) => {
    const team = teamDisplay(row.id);
    return {
      id: team.id,
      name: team.name,
      shortName: team.shortName,
      code: team.code,
      href: teamHref(team.id),
      keys: [team.slug, team.place, team.shortName, ...(TEAM_ALIASES[team.id] ?? [])],
    };
  });
}

export function prepareTeams(teams: readonly SearchTeam[]): PreparedTeam[] {
  return teams.map((team) => ({
    team,
    keys: [team.name, team.code, ...team.keys].map(fold).filter(Boolean),
    code: fold(team.code),
  }));
}

/** Players keep the order they arrive in as the tie-break (the index route sends the best scorers first). */
export function preparePlayers(players: readonly SearchPlayer[]): PreparedPlayer[] {
  return players.map((player) => ({ player, name: fold(player.name) }));
}

export type TeamResult = { team: SearchTeam; tier: number };
export type PlayerResult = { player: SearchPlayer; tier: number };

/** Every team that matches, best first. */
export function searchTeams(prepared: readonly PreparedTeam[], rawQuery: string): TeamResult[] {
  const query = fold(rawQuery);
  if (!query) return [];
  const results: TeamResult[] = [];
  for (const { team, keys } of prepared) {
    const tier = bestTier(keys, query);
    if (tier !== null) results.push({ team, tier });
  }
  return results.sort((a, b) => a.tier - b.tier || a.team.name.localeCompare(b.team.name));
}

/** Every player who matches, best first, then in the index's order. */
export function searchPlayers(prepared: readonly PreparedPlayer[], rawQuery: string): PlayerResult[] {
  const query = fold(rawQuery);
  if (!query) return [];
  const results: PlayerResult[] = [];
  for (const { player, name } of prepared) {
    const tier = matchTier(name, query);
    if (tier !== null) results.push({ player, tier });
  }
  return results.sort((a, b) => a.tier - b.tier);
}

const JOINERS = new Set(["at", "vs", "v", "versus", "and"]);

/** Games named by both teams, in either order: "lakers celtics", "den at lal". */
export function searchGames(games: readonly SearchGame[], teams: readonly PreparedTeam[], rawQuery: string): SearchGame[] {
  const words = fold(rawQuery).split(" ").filter((word) => word && !JOINERS.has(word));
  if (words.length < 2) return [];
  const byId = new Map(teams.map((entry) => [entry.team.id, entry]));
  const names = (teamId: string, word: string) => {
    const tier = bestTier(byId.get(teamId)?.keys ?? [], word);
    return tier !== null && tier <= 2;
  };
  return games.filter((game) => {
    const away = words.map((word) => names(game.awayId, word));
    const home = words.map((word) => names(game.homeId, word));
    return words.every((_, i) => away[i] || home[i]) && away.some(Boolean) && home.some(Boolean);
  });
}

// ---------------------------------------------------------------------------------------

export type FoundRow =
  | { kind: "team"; key: string; href: string; team: SearchTeam }
  | { kind: "game"; key: string; href: string; game: SearchGame }
  | { kind: "player"; key: string; href: string; player: SearchPlayer }
  | { kind: "page"; key: string; href: string; page: SearchPage };

export type FindInput = {
  teams: readonly PreparedTeam[];
  players: readonly PreparedPlayer[];
  games: readonly SearchGame[];
  pages: readonly SearchPage[];
  gameHref: (id: string) => string;
  playerHref: (id: string) => string;
};

/** How many of a lone matching team's best scorers follow it. */
const MATES = 4;

/** What an empty finder offers: every live game, then the next three to tip. */
export function idleRows({ games, gameHref }: Pick<FindInput, "games" | "gameHref">): FoundRow[] {
  const byTip = [...games].sort((a, b) => Date.parse(a.tipUtc) - Date.parse(b.tipUtc));
  return [...byTip.filter((game) => game.state === "live"), ...byTip.filter((game) => game.state === "next").slice(0, 3)].map(
    (game) => ({ kind: "game", key: `g${game.id}`, href: gameHref(game.id), game }),
  );
}

/**
 * One list for what was typed: teams, with their games when at most three teams are meant;
 * players, and a lone team's best scorers; the site's own pages. `playerTotal` counts every
 * player whose name matches, for the link to the rest of them.
 */
export function find(input: FindInput, rawQuery: string, limit = 8): { rows: FoundRow[]; playerTotal: number } {
  const query = fold(rawQuery);
  if (!query) return { rows: [], playerTotal: 0 };
  const ranked: Array<{ tier: number; order: number; row: FoundRow }> = [];

  const teams = searchTeams(input.teams, rawQuery);
  teams.forEach(({ team, tier }) => ranked.push({ tier, order: 0, row: { kind: "team", key: `t${team.id}`, href: team.href, team } }));

  // "la" also sits inside "Dallas" and "Cleveland": only the teams a word of whose name starts
  // with it are meant, unless none does.
  const starts = teams.filter(({ tier }) => tier < 3);
  const meant = starts.length > 0 ? starts : teams;
  const teamIds = new Set(meant.map(({ team }) => team.id));
  const games =
    meant.length > 0 && meant.length < 4
      ? input.games.filter((game) => teamIds.has(game.awayId) || teamIds.has(game.homeId))
      : meant.length === 0
        ? searchGames(input.games, input.teams, rawQuery)
        : [];
  games.forEach((game) => ranked.push({ tier: 1.5, order: 1, row: { kind: "game", key: `g${game.id}`, href: input.gameHref(game.id), game } }));

  const player = (entry: SearchPlayer): FoundRow => ({ kind: "player", key: `p${entry.id}`, href: input.playerHref(entry.id), player: entry });
  const players = searchPlayers(input.players, rawQuery);
  players.forEach(({ player: entry, tier }) => ranked.push({ tier, order: 2, row: player(entry) }));
  if (meant.length === 1) {
    const named = new Set(players.map((hit) => hit.player.id));
    input.players
      .map((entry) => entry.player)
      .filter((entry) => entry.team === meant[0].team.id && entry.points !== null && !named.has(entry.id))
      .sort((a, b) => b.points! - a.points!)
      .slice(0, MATES)
      .forEach((entry) => ranked.push({ tier: 5, order: 2, row: player(entry) }));
  }

  for (const page of input.pages) {
    const tier = bestTier([page.name, ...(page.keys ?? [])].map(fold), query);
    if (tier !== null && tier < 3) ranked.push({ tier, order: 3, row: { kind: "page", key: page.href, href: page.href, page } });
  }

  // Array.prototype.sort is stable, so each group keeps its own order within a tier.
  const rows = ranked.sort((a, b) => a.tier - b.tier || a.order - b.order).map(({ row }) => row);
  return { rows: rows.slice(0, limit), playerTotal: players.length };
}
