import type { Conference, Division, SeasonTeam } from "@/lib/season/types";

/** A league team plus its display colors, used only for team-specific marks in the UI. */
export type LeagueTeam = SeasonTeam & {
  /** The team's own color as six hex digits, no leading #: what it wears on its own. */
  color: string;
  /** Its second color, no leading #: worn only in a game against a team too close to `color`. */
  alternateColor: string;
  /** What wearing the second color costs when a pair is chosen (`teamPairColors`): little for a famous gold or orange, more for plain black. */
  alternateCost: number;
};

function team(
  id: string,
  abbreviation: string,
  name: string,
  shortName: string,
  conference: Conference,
  division: Division,
  color: string,
  alternateColor: string,
  alternateCost: number,
): LeagueTeam {
  return { id, abbreviation, name, shortName, conference, division, color, alternateColor, alternateCost };
}

// Division membership has been stable since the 2004-05 realignment, which is
// also the start of the stored history. ESPN IDs follow the franchise, so
// New Jersey and Brooklyn share ID 17 and Seattle and Oklahoma City share ID 25.
// Colors are the v13 palette, two a team, set by hand. Every first color is at least 3:1 on
// white; what a pair of teams wears in a game is `teamPairColors`' choice between the four.
export const SEASON_TEAMS: readonly LeagueTeam[] = [
  team("1", "ATL", "Atlanta Hawks", "Hawks", "East", "Southeast", "c8102e", "e0a21a", 10),
  team("2", "BOS", "Boston Celtics", "Celtics", "East", "Atlantic", "007a33", "a8874a", 10),
  team("17", "BKN", "Brooklyn Nets", "Nets", "East", "Atlantic", "111111", "777d84", 10),
  team("30", "CHA", "Charlotte Hornets", "Hornets", "East", "Southeast", "00788c", "1d1160", 10),
  team("4", "CHI", "Chicago Bulls", "Bulls", "East", "Central", "ce1141", "111111", 14),
  team("5", "CLE", "Cleveland Cavaliers", "Cavaliers", "East", "Central", "860038", "e0a21a", 6),
  team("6", "DAL", "Dallas Mavericks", "Mavericks", "West", "Southwest", "0064b1", "00285e", 10),
  team("7", "DEN", "Denver Nuggets", "Nuggets", "West", "Northwest", "0e2240", "e3a90f", 6),
  team("8", "DET", "Detroit Pistons", "Pistons", "East", "Central", "1d42ba", "c8102e", 10),
  team("9", "GS", "Golden State Warriors", "Warriors", "West", "Pacific", "1d428a", "edb012", 4),
  team("10", "HOU", "Houston Rockets", "Rockets", "West", "Southwest", "ce1141", "111111", 14),
  team("11", "IND", "Indiana Pacers", "Pacers", "East", "Central", "002d62", "e8a916", 4),
  team("12", "LAC", "LA Clippers", "Clippers", "West", "Pacific", "c8102e", "1d428a", 10),
  team("13", "LAL", "Los Angeles Lakers", "Lakers", "West", "Pacific", "552583", "e8a916", 8),
  team("29", "MEM", "Memphis Grizzlies", "Grizzlies", "West", "Southwest", "5d76a9", "12173f", 10),
  team("14", "MIA", "Miami Heat", "Heat", "East", "Southeast", "98002e", "ee9512", 10),
  team("15", "MIL", "Milwaukee Bucks", "Bucks", "East", "Central", "00471b", "0077c0", 10),
  team("16", "MIN", "Minnesota Timberwolves", "Timberwolves", "West", "Northwest", "236192", "5fa014", 10),
  team("3", "NO", "New Orleans Pelicans", "Pelicans", "West", "Southwest", "0c2340", "a3864a", 10),
  team("18", "NY", "New York Knicks", "Knicks", "East", "Atlantic", "006bb6", "ee7a1c", 6),
  team("25", "OKC", "Oklahoma City Thunder", "Thunder", "West", "Northwest", "007ac1", "ef3b24", 10),
  team("19", "ORL", "Orlando Magic", "Magic", "East", "Southeast", "0077c0", "111111", 14),
  team("20", "PHI", "Philadelphia 76ers", "76ers", "East", "Atlantic", "006bb6", "e3164a", 10),
  team("21", "PHX", "Phoenix Suns", "Suns", "West", "Pacific", "e56020", "1d1160", 10),
  team("22", "POR", "Portland Trail Blazers", "Trail Blazers", "West", "Northwest", "da3439", "111111", 14),
  team("23", "SAC", "Sacramento Kings", "Kings", "West", "Pacific", "5a2d81", "63727a", 10),
  team("24", "SA", "San Antonio Spurs", "Spurs", "West", "Southwest", "111111", "8a8d8f", 10),
  team("28", "TOR", "Toronto Raptors", "Raptors", "East", "Atlantic", "ce1141", "111111", 14),
  team("26", "UTAH", "Utah Jazz", "Jazz", "West", "Northwest", "002b5c", "ee9512", 6),
  team("27", "WSH", "Washington Wizards", "Wizards", "East", "Southeast", "002b5c", "e31837", 10),
];

export const TEAM_COUNT = SEASON_TEAMS.length;
/** Index of the home-court state, after the 30 team ratings. */
export const HCA_INDEX = TEAM_COUNT;
export const STATE_SIZE = TEAM_COUNT + 1;

const BY_ID = new Map(SEASON_TEAMS.map((row, index) => [row.id, { row, index }]));

export function isLeagueTeam(id: string): boolean {
  return BY_ID.has(id);
}

export function teamById(id: string): LeagueTeam {
  const entry = BY_ID.get(id);
  if (!entry) throw new Error(`Unknown ESPN team ID: ${id}`);
  return entry.row;
}

export function teamIndex(id: string): number {
  const entry = BY_ID.get(id);
  if (!entry) throw new Error(`Unknown ESPN team ID: ${id}`);
  return entry.index;
}

// Repo historical files use Basketball-Reference codes. Joins go through this
// explicit map and fail closed on anything unrecognised.
const REPO_CODE_TO_ID: Record<string, string> = {
  ATL: "1",
  BOS: "2",
  BRK: "17",
  NJN: "17",
  CHO: "30",
  CHA: "30",
  CHI: "4",
  CLE: "5",
  DAL: "6",
  DEN: "7",
  DET: "8",
  GSW: "9",
  HOU: "10",
  IND: "11",
  LAC: "12",
  LAL: "13",
  MEM: "29",
  MIA: "14",
  MIL: "15",
  MIN: "16",
  NOP: "3",
  NOH: "3",
  NYK: "18",
  OKC: "25",
  SEA: "25",
  ORL: "19",
  PHI: "20",
  PHO: "21",
  POR: "22",
  SAC: "23",
  SAS: "24",
  TOR: "28",
  UTA: "26",
  WAS: "27",
};

export function teamIdFromRepoCode(code: string): string {
  const id = REPO_CODE_TO_ID[code.toUpperCase()];
  if (!id) throw new Error(`Unknown repo team code: ${code}`);
  return id;
}
