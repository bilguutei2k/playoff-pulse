import { describe, expect, it } from "vitest";
import { funnel, type FunnelTeam, type RoadChances } from "@/lib/view/charts/funnel";
import type { OddsRow } from "@/lib/view/odds";
import { allMissed, roadKey, roadTeams, roadText, roadWord, titleWords } from "@/lib/view/odds-road";

describe("the road to the title in words", () => {
  it("copies a team's five chances in the order of the rounds", () => {
    const row = { teamId: "2", conference: "East", makePlayoffs: 0.9, reachSemifinals: 0.5, reachConferenceFinals: 0.3, reachFinals: 0.2, champion: 0.1 };
    expect(roadTeams([row as OddsRow])).toEqual([{ teamId: "2", conference: "East", chances: [0.9, 0.5, 0.3, 0.2, 0.1] }]);
  });

  it("prints a chance beside the name, never a certainty from simulations", () => {
    expect(roadWord([1, 0.9, 0.6, 0.4, 0.2], false)).toBe(">99%");
    expect(roadWord([0, 0, 0, 0, 0], false)).toBe("<1%");
    expect(roadWord([0.344, 0.1, 0, 0, 0], false)).toBe("34%");
  });

  it("says where a team stands once it is settled", () => {
    expect(roadWord([1, 1, 0.5, 0.3, 0.1], true)).toBe("in");
    expect(roadWord([1, 1, 0, 0, 0], true)).toBe("out");
    expect(roadWord([0, 0, 0, 0, 0], true)).toBe("out");
    expect(roadWord([1, 1, 1, 1, 1], true)).toBe("won");
    // The play-in: not decided yet.
    expect(roadWord([0.46, 0.1, 0.02, 0.01, 0.004], true)).toBe("46%");
    expect(roadWord([0.26, 0.04, 0.01, 0, 0], true)).toBe("26%");
    expect(roadWord([1, 0.02, 0, 0, 0], true)).toBe("in");
  });

  it("names the title won only for a fact", () => {
    expect(titleWords(1, true)).toBe("won the title");
    expect(titleWords(1, false)).toBe("win the title");
    expect(titleWords(0.21, true)).toBe("win the title");
  });

  it("reads one team's road out", () => {
    expect(roadText([0.999, 0.86, 0.64, 0.43, 0.21], false)).toBe("Playoffs >99%, Semifinals 86%, Conf. finals 64%, Finals 43%, title 21%");
    expect(roadText([1, 1, 0, 0, 0], true)).toBe("Playoffs 100%, Semifinals 100%, Conf. finals 0%, Finals 0%, title 0%");
  });

  it("says one phrase for a list that all missed, and only then", () => {
    const missed: RoadChances = [0, 0, 0, 0, 0];
    expect(allMissed([missed, missed], true)).toBe(true);
    expect(allMissed([missed, missed], false)).toBe(false);
    expect(allMissed([missed, [0.2, 0, 0, 0, 0]], true)).toBe(false);
    expect(allMissed([], true)).toBe(false);
  });
});

describe("what the colors mean", () => {
  const team = (teamId: string, conference: "West" | "East", ...chances: number[]): FunnelTeam => ({ teamId, conference, chances: chances as unknown as RoadChances });
  const key = (teams: FunnelTeam[], exact: boolean) => roadKey(funnel(teams, { exact })!);

  it("speaks of color alone until a series is won", () => {
    const teams = [team("a", "West", 1, 0.6, 0.4, 0.2, 0.1), team("b", "East", 1, 0.7, 0.5, 0.3, 0.2)];
    expect(key(teams, false)).toBe("In color: the likeliest to win the title");
    expect(key(teams, true)).toBe("In color: the likeliest to win the title");
  });

  it("names the black once a round is won, and drops the color when only the Finals are left", () => {
    expect(key([team("a", "West", 1, 1, 0.4, 0.2, 0.1), team("b", "East", 1, 0.7, 0.5, 0.3, 0.2)], true)).toBe(
      "Black: rounds already won. In color: the likeliest to win the title",
    );
    expect(key([team("a", "West", 1, 1, 1, 1, 0.6), team("b", "East", 1, 1, 1, 1, 0.4)], true)).toBe("Black: rounds already won");
    expect(key([team("a", "West", 1, 1, 1, 1, 1), team("b", "East", 1, 1, 1, 1, 0)], true)).toBe("Black: rounds already won");
  });
});
