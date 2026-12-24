// The state of /players kept in its address through useQueryState: the search, the least
// minutes, the team, the order, and the player shown above the map. The page reads the same
// query on the server, so a shared link arrives finished. Parsing is forgiving (an unknown
// value falls back to its default) and serializing omits defaults, so the plain route stays
// "/players". The 548 score is no sort key: it is not a ranking. Display only. Tests:
// tests/players-query.test.ts.

import { defaultDescending, SORT_KEYS, type SortKey } from "@/lib/view/player-rows";
import { teamBySlug, teamDisplay } from "@/lib/view/teams";

export type PlayersQuery = {
  q: string;
  /** Minutes a game or more. */
  min: number;
  team: string | null;
  sort: SortKey;
  descending: boolean;
  /** Athlete ID of the player chosen on the map, in the table or by a link. */
  player: string | null;
};

/** The least minutes a reader can ask for; the page opens on players of 10 or more. */
export const MINUTES = [0, 10, 20, 30] as const;

export const PLAYERS_DEFAULT: PlayersQuery = { q: "", min: 10, team: null, sort: "points", descending: true, player: null };

const LONGEST_SEARCH = 60;

export function parsePlayersQuery(search: string): PlayersQuery {
  const params = new URLSearchParams(search);
  const read = (name: string) => (params.get(name) ?? "").trim();
  const min = Number(read("min"));
  const sort = SORT_KEYS.find((key) => key.toLowerCase() === read("sort").toLowerCase()) ?? PLAYERS_DEFAULT.sort;
  const dir = read("dir").toLowerCase();
  return {
    q: read("q").slice(0, LONGEST_SEARCH),
    min: read("min") !== "" && (MINUTES as readonly number[]).includes(min) ? min : PLAYERS_DEFAULT.min,
    team: read("team") ? (teamBySlug(read("team"))?.id ?? null) : null,
    sort,
    descending: dir === "asc" ? false : dir === "desc" ? true : defaultDescending(sort),
    player: /^\d{1,12}$/.test(read("player")) ? read("player") : null,
  };
}

export function serializePlayersQuery(query: PlayersQuery): string {
  const params = new URLSearchParams();
  const q = query.q.trim();
  if (q) params.set("q", q);
  if (query.min !== PLAYERS_DEFAULT.min) params.set("min", String(query.min));
  if (query.team) params.set("team", teamDisplay(query.team).code);
  if (query.sort !== PLAYERS_DEFAULT.sort) params.set("sort", query.sort);
  if (query.descending !== defaultDescending(query.sort)) params.set("dir", query.descending ? "desc" : "asc");
  if (query.player) params.set("player", query.player);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** "/players?team=GSW". */
export const teamPlayersHref = (teamId: string) => `/players?team=${teamDisplay(teamId).code}`;
