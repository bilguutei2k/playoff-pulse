import { describe, expect, it } from "vitest";
import {
  find,
  fold,
  idleRows,
  matchTier,
  preparePlayers,
  prepareTeams,
  searchPlayers,
  searchTeamList,
  searchTeams,
  type FoundRow,
  type SearchGame,
} from "@/components/layout/site-search-match";

const teams = prepareTeams(searchTeamList());
const teamNames = (query: string) => searchTeams(teams, query).map((hit) => hit.team.name);

const players = preparePlayers([
  // Arrives best scorer first, as /api/search-index sends it.
  { id: "1", name: "Shai Gilgeous-Alexander", team: "25", points: 30.9 },
  { id: "2", name: "Nikola Jokić", team: "7", points: 28.4 },
  { id: "3", name: "LeBron James", team: "13", points: 24.1 },
  { id: "4", name: "P.J. Washington", team: "6", points: 18.2 },
  { id: "5", name: "De'Aaron Fox", team: "24", points: 17.7 },
  { id: "6", name: "Kristaps Porziņģis", team: "1", points: 17.1 },
  { id: "7", name: "Jalen Williams", team: "25", points: 16.6 },
  { id: "8", name: "James Harden", team: "12", points: 15.5 },
  { id: "9", name: "Rookie Unplayed", team: "25", points: null },
]);
const playerNames = (query: string) => searchPlayers(players, query).map((hit) => hit.player.name);

const game = (id: string, awayId: string, homeId: string, state: SearchGame["state"], tipUtc: string): SearchGame => ({
  id,
  awayId,
  homeId,
  tipUtc,
  etDate: tipUtc.slice(0, 10),
  state,
  awayScore: state === "next" ? null : 66,
  homeScore: state === "next" ? null : 70,
  detail: state === "live" ? "5:57 - 3rd" : "",
});
const games = [
  game("g4", "2", "20", "next", "2026-12-22T04:00:00Z"),
  game("g1", "11", "13", "live", "2026-12-22T01:00:00Z"),
  game("g2", "7", "12", "live", "2026-12-22T01:30:00Z"),
  game("g3", "25", "3", "next", "2026-12-22T03:00:00Z"),
  game("g5", "1", "14", "next", "2026-12-23T00:00:00Z"),
  game("g6", "4", "5", "next", "2026-12-23T00:30:00Z"),
  game("g7", "10", "16", "final", "2026-12-21T23:00:00Z"),
];
const input = {
  teams,
  players,
  games,
  pages: [
    { name: "Injuries", href: "/injuries" },
    { name: "Rankings", href: "/rankings", keys: ["ratings"] },
  ],
  gameHref: (id: string) => `/game/${id}`,
  playerHref: (id: string) => `/players/${id}`,
};
const label = (row: FoundRow) =>
  row.kind === "team" ? row.team.code : row.kind === "game" ? row.game.id : row.kind === "player" ? row.player.name : row.page.name;
const found = (query: string, limit?: number) => find(input, query, limit).rows.map(label);

describe("fold", () => {
  it("drops accents, case and periods, and reads other punctuation as a space", () => {
    expect(fold("Nikola Jokić")).toBe("nikola jokic");
    expect(fold("P.J. Washington")).toBe("pj washington");
    expect(fold("De'Aaron Fox")).toBe("deaaron fox");
    expect(fold("Shai Gilgeous-Alexander")).toBe("shai gilgeous alexander");
    expect(fold("  Porziņģis  ")).toBe("porzingis");
    expect(fold("Philadelphia 76ers")).toBe("philadelphia 76ers");
  });
});

describe("matchTier", () => {
  const at = (text: string, query: string) => matchTier(fold(text), fold(query));

  it("ranks whole, start, word start, inside a word, then every word in any order", () => {
    expect(at("Boston Celtics", "boston celtics")).toBe(0);
    expect(at("Boston Celtics", "bos")).toBe(1);
    expect(at("Boston Celtics", "celt")).toBe(2);
    expect(at("Boston Celtics", "eltic")).toBe(3);
    expect(at("Boston Celtics", "celtics bos")).toBe(4);
    expect(at("Boston Celtics", "x")).toBeNull();
  });

  it("does not match a single letter inside a word", () => {
    expect(at("Boston Celtics", "o")).toBeNull();
  });
});

describe("searchTeams", () => {
  it("matches city, nickname and tricode", () => {
    expect(teamNames("oklahoma")).toEqual(["Oklahoma City Thunder"]);
    expect(teamNames("thunder")).toEqual(["Oklahoma City Thunder"]);
    expect(teamNames("OKC")).toEqual(["Oklahoma City Thunder"]);
    expect(teamNames("gsw")[0]).toBe("Golden State Warriors");
    expect(teamNames("gs")[0]).toBe("Golden State Warriors");
    expect(teamNames("blazers")).toEqual(["Portland Trail Blazers"]);
    expect(teamNames("sixers")).toEqual(["Philadelphia 76ers"]);
    expect(teamNames("76")).toEqual(["Philadelphia 76ers"]);
  });

  it("puts exact codes and name starts first", () => {
    expect(teamNames("la").slice(0, 2)).toEqual(["LA Clippers", "Los Angeles Lakers"]);
    expect(teamNames("los angeles")).toEqual(expect.arrayContaining(["LA Clippers", "Los Angeles Lakers"]));
    expect(teamNames("ny")[0]).toBe("New York Knicks");
  });

  it("finds nothing for an empty query", () => {
    expect(teamNames("   ")).toEqual([]);
  });
});

describe("searchPlayers", () => {
  it("matches any part of the name, accent-insensitively", () => {
    expect(playerNames("jokic")).toEqual(["Nikola Jokić"]);
    expect(playerNames("Jokić")).toEqual(["Nikola Jokić"]);
    expect(playerNames("porzingis")).toEqual(["Kristaps Porziņģis"]);
    expect(playerNames("gilgeous alexander")).toEqual(["Shai Gilgeous-Alexander"]);
    expect(playerNames("alexander")).toEqual(["Shai Gilgeous-Alexander"]);
    expect(playerNames("pj")).toEqual(["P.J. Washington"]);
    expect(playerNames("deaaron")).toEqual(["De'Aaron Fox"]);
  });

  it("ranks name starts before later words, then keeps the index order", () => {
    // "James Harden" starts with it; "LeBron James" has it as a later word.
    expect(playerNames("james")).toEqual(["James Harden", "LeBron James"]);
    // Both names start with it: the index's order (best scorer first) breaks the tie.
    expect(playerNames("ja")).toEqual(["Jalen Williams", "James Harden", "LeBron James"]);
  });
});

describe("find", () => {
  it("answers a team with its games and its best scorers", () => {
    expect(found("okc")).toEqual(["OKC", "g3", "Shai Gilgeous-Alexander", "Jalen Williams"]);
  });

  it("puts both teams of a shared prefix before their games", () => {
    expect(found("la").slice(0, 2)).toEqual(["LAC", "LAL"]);
    expect(found("la")).toEqual(expect.arrayContaining(["g1", "g2"]));
  });

  it("finds a game by its two teams, in either order", () => {
    expect(found("lakers pacers")).toEqual(["g1"]);
    expect(found("ind at lal")).toEqual(["g1"]);
    expect(found("lakers celtics")).toEqual([]);
  });

  it("finds pages by name and by their other words, never from inside a word", () => {
    expect(found("injur")).toEqual(["Injuries"]);
    expect(found("ratings")).toEqual(["Rankings"]);
    expect(found("njuries")).toEqual([]);
  });

  it("stops at the limit and still counts every matching player", () => {
    const { rows, playerTotal } = find(input, "j", 2);
    expect(rows).toHaveLength(2);
    expect(playerTotal).toBeGreaterThan(2);
  });

  it("is empty for an empty query", () => {
    expect(find(input, "  ")).toEqual({ rows: [], playerTotal: 0 });
  });
});

describe("idleRows", () => {
  it("offers every live game, then the next three to tip", () => {
    expect(idleRows(input).map(label)).toEqual(["g1", "g2", "g3", "g4", "g5"]);
  });
});
