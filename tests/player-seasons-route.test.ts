// GET /api/player-seasons/{team} and its loader (src/app/players/load.ts): whose seasons it
// answers with, where they are read from, and what it says when it cannot.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/player-seasons/[team]/route";
import { unpackSeasons, type PackedSeasons, type PlayerSeason } from "@/lib/view/player-season";

const GSW = "9";
const LAL = "13";
const NOP = "3";

const published: { index: unknown; files: Record<string, unknown>; read: string[] } = { index: null, files: {}, read: [] };

vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
vi.mock("@/lib/live-data/published", () => ({
  getPlayerIndex: async () => published.index,
  getTeamPlayers: async (teamId: string) => {
    published.read.push(teamId);
    return published.files[teamId] ?? null;
  },
}));

const game = (gameId: string, etDate: string, opponentId: string, home: boolean) => ({ gameId, etDate, opponentId, home });
const line = (gameId: string, etDate: string, points: number) => ({ gameId, etDate, played: true, points });
const player = (athleteId: string, log: unknown[]) => ({ athleteId, log, injuries: [] });

const ask = (team: string) => GET(new Request("http://localhost/"), { params: Promise.resolve({ team }) });
const seasonsOf = async (response: Response) => unpackSeasons((await response.json()) as PackedSeasons) as Map<string, PlayerSeason>;

describe("a team's seasons", () => {
  beforeEach(() => {
    published.read = [];
    published.index = {
      players: [
        { athleteId: "1", teamId: GSW, teamIds: [GSW] },
        { athleteId: "2", teamId: GSW, teamIds: [LAL, GSW] },
        { athleteId: "3", teamId: LAL, teamIds: [LAL] },
      ],
    };
    published.files = {
      [GSW]: {
        teamId: GSW,
        games: [game("a", "2026-11-05", NOP, true), game("b", "2026-11-07", LAL, false)],
        players: [player("1", [line("a", "2026-11-05", 31)]), player("2", [line("b", "2026-11-07", 12)])],
      },
      [LAL]: { teamId: LAL, games: [game("c", "2026-11-04", NOP, false)], players: [player("2", [line("c", "2026-11-04", 8)]), player("3", [])] },
    };
  });

  it("are those of its present players, with a traded player's earlier games", async () => {
    const response = await ask("gs");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, s-maxage=300, stale-while-revalidate=600");
    const seasons = await seasonsOf(response);
    expect([...seasons.keys()].sort()).toEqual(["1", "2"]);
    expect(seasons.get("1")).toEqual([["2026-11-05", NOP, 1, 31], ["2026-11-07", LAL, 0, null]]);
    expect(seasons.get("2")).toEqual([["2026-11-04", NOP, 0, 8], ["2026-11-07", LAL, 0, 12]]);
    // Two files, not thirty.
    expect(published.read.sort()).toEqual([LAL, GSW]);
  });

  it("leave out a traded player whose earlier team cannot be read, not cut his season short", async () => {
    delete published.files[LAL];
    const seasons = await seasonsOf(await ask("gs"));
    expect([...seasons.keys()]).toEqual(["1"]);
  });

  it("are a 404 for a team there is not, before anything is read", async () => {
    for (const team of ["xyz", "", "../index", "9", "GS "]) {
      const response = await ask(team);
      expect(response.status, team).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
    }
    expect(published.read).toEqual([]);
  });

  it("are a 503, never kept, while the files are not published", async () => {
    published.files = {};
    expect((await ask("gs")).status).toBe(503);
    published.index = null;
    const response = await ask("gs");
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
