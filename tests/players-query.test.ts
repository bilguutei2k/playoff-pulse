// The address of /players (src/app/players/query.ts).
import { describe, expect, it } from "vitest";
import { parsePlayersQuery, PLAYERS_DEFAULT, serializePlayersQuery, teamPlayersHref, type PlayersQuery } from "@/app/players/query";

const GSW = "9";

describe("players query", () => {
  it("round-trips everything it holds", () => {
    const query: PlayersQuery = { q: "Dončić", min: 20, team: GSW, sort: "minutes", descending: false, player: "3975" };
    const search = serializePlayersQuery(query);
    expect(search).toBe("?q=Don%C4%8Di%C4%87&min=20&team=GSW&sort=minutes&dir=asc&player=3975");
    expect(parsePlayersQuery(search)).toEqual(query);
    expect(serializePlayersQuery({ ...PLAYERS_DEFAULT, sort: "name", descending: false })).toBe("?sort=name");
    expect(serializePlayersQuery({ ...PLAYERS_DEFAULT, descending: false })).toBe("?dir=asc");
    expect(serializePlayersQuery({ ...PLAYERS_DEFAULT, min: 0 })).toBe("?min=0");
  });

  it("writes nothing for the default and reads the default from anything else", () => {
    expect(serializePlayersQuery(PLAYERS_DEFAULT)).toBe("");
    for (const search of ["", "?", "?min=&team=&sort=&player=", "?min=15&team=XXX&sort=height&player=curry", "?q=%20%20", "?player=1234567890123", "?%E0%A4%A"]) {
      expect(parsePlayersQuery(search)).toEqual(PLAYERS_DEFAULT);
    }
  });

  it("reads the links the page had before v13, but no longer an order by the 548 score", () => {
    expect(parsePlayersQuery("?team=gsw").team).toBe(GSW);
    expect(parsePlayersQuery("?team=GS").team).toBe(GSW);
    expect(parsePlayersQuery("?sort=fieldGoal")).toMatchObject({ sort: "fieldGoal", descending: true });
    expect(parsePlayersQuery("?sort=status")).toMatchObject({ sort: "status", descending: false });
    expect(parsePlayersQuery("?q=curry&min=0")).toMatchObject({ q: "curry", min: 0 });
    expect(parsePlayersQuery("?sort=score")).toEqual(PLAYERS_DEFAULT);
  });

  it("links a team's players by its code", () => {
    expect(teamPlayersHref(GSW)).toBe("/players?team=GSW");
  });
});
