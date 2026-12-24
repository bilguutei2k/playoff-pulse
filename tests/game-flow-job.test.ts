// The job's score flows (scripts/live/flow-collect.ts): built from the summary it already
// fetches, seeded from stored lineup changes, backfilled inside the run's limits, written only
// when they pass their check, and listed in the manifest only then. Above all, that none of it
// can throw, delay a seal or fail `verify:live`.

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storeStint, type StintDay, type StoredStintGame } from "@/lib/score/live-stints";
import { addDays } from "@/lib/season/dates";
import type { FlowDay, StoredFlowGame } from "@/lib/season/game-flow-store";
import type { PlayerGamesDay } from "@/lib/season/player-stats";
import { flowDayPath, isModelViewPath } from "@/lib/season/site-files";
import type { SeasonGame } from "@/lib/season/types";
import {
  addFlowFromSummary,
  backfillFlows,
  FLOW_BACKFILL_PER_RUN,
  FLOW_MAX_TRIES,
  flowBackfillCap,
  loadFlowDays,
  writeFlowDays,
} from "../scripts/live/flow-collect";
import { collectPlayerGames } from "../scripts/live/live-availability";
import { expectedSiteFiles, isShadowPath, listedFlowFiles } from "../scripts/live/site-files";
import { reportFlowStore } from "../scripts/verify/game-flow-checks";

const ROOT = path.join(__dirname, "..");
const LABEL = "2026-27";
type Fixture = { game: SeasonGame & { homeScore: number; awayScore: number }; summary: { plays: Array<Record<string, unknown>> } };
const fixture = (id: string): Fixture => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "flow", `${id}.json`), "utf-8"));
  return { ...raw, game: { ...raw.game, season: 2027, kind: "regular", neutral: false, status: "final" } };
};
const GOOD = fixture("401910162");
const REFUSED = fixture("401910021");

/** The real game under another ID and date, so a season can have many of it. */
const copyOf = (id: string, etDate: string, extra: Partial<SeasonGame> = {}): SeasonGame => ({ ...GOOD.game, id, etDate, tipUtc: `${etDate}T23:30Z`, ...extra });
const playersOf = (games: readonly SeasonGame[]): Map<string, PlayerGamesDay> => {
  const days = new Map<string, PlayerGamesDay>();
  for (const game of games) {
    const day = days.get(game.etDate) ?? { version: 1 as const, etDate: game.etDate, athletes: {}, games: {} };
    day.games[game.id] = {} as never;
    days.set(game.etDate, day);
  }
  return days;
};
/** Stints that add up to 95 to 112: one lineup a side a quarter. */
const stintsOf = (game: SeasonGame): StoredStintGame => ({
  gameId: game.id,
  etDate: game.etDate,
  kind: "regular",
  homeId: game.homeId,
  awayId: game.awayId,
  homeScore: 112,
  awayScore: 95,
  audit: {} as never,
  stints: ([[26, 32], [23, 31], [26, 33], [20, 16]] as const).map(([away, home], at) =>
    storeStint({ period: at + 1, seconds: 720, home: ["1", "2", "3", "4", "5"], away: ["6", "7", "8", "9", "10"], homePoints: home, awayPoints: away, homePossessions: 25, awayPossessions: 25 } as never),
  ),
});
const stintDaysOf = (games: readonly SeasonGame[]): Map<string, StintDay> => {
  const days = new Map<string, StintDay>();
  for (const game of games) {
    const day = days.get(game.etDate) ?? ({ version: 1, etDate: game.etDate, games: {} } as unknown as StintDay);
    day.games[game.id] = stintsOf(game);
    days.set(game.etDate, day);
  }
  return days;
};

let live: string;
beforeEach(() => {
  live = fs.mkdtempSync(path.join(os.tmpdir(), "flows-"));
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(live, { recursive: true, force: true });
});
const file = (etDate: string) => path.join(live, flowDayPath(LABEL, etDate));

describe("a new game's flow", () => {
  it("comes from the summary the job fetched for its player lines", () => {
    const days = new Map<string, FlowDay>();
    expect(addFlowFromSummary(days, GOOD.game, GOOD.summary, undefined)).toMatchObject({ source: "plays", rejected: null, tries: 1 });
    expect(Object.keys(days.get(GOOD.game.etDate)!.games)).toEqual([GOOD.game.id]);
  });

  it("keeps the coarser line of its lineup changes when its plays are refused", () => {
    const days = new Map<string, FlowDay>();
    const nonsense = { nothing: true };
    expect(addFlowFromSummary(days, GOOD.game, nonsense, stintsOf(GOOD.game))).toMatchObject({
      source: "stints",
      rejected: expect.stringMatching(/^plays: /),
      tries: 1,
      changes: [[720, 26, 32], [1440, 49, 63], [2160, 75, 96], [2880, 95, 112]],
    });
    // Read again and again, it keeps that line and counts; a good read replaces it.
    expect(addFlowFromSummary(days, GOOD.game, nonsense, undefined)).toMatchObject({ source: "stints", tries: 2 });
    expect(addFlowFromSummary(days, GOOD.game, GOOD.summary, undefined)).toMatchObject({ source: "plays", rejected: null, tries: 3 });
    expect(addFlowFromSummary(days, REFUSED.game, REFUSED.summary, undefined)).toMatchObject({ source: null, changes: null });
  });

  it("built in the collector's callback, costs neither the lines nor the stints when it throws", async () => {
    const labels = ["MIN", "PTS", "FG", "3PT", "FT", "REB", "AST", "TO", "STL", "BLK", "OREB", "DREB", "PF", "+/-"];
    const team = (id: string, player: string, points: number) => ({
      team: { id },
      statistics: [{ labels, athletes: [{ athlete: { id: player, displayName: player, position: { abbreviation: "G" } }, starter: true, didNotPlay: false, stats: ["30", String(points), "10-20", "0-0", `${points - 20}-${points - 20}`, "5", "3", "1", "1", "0", "1", "4", "2", "+0"] }] }],
    });
    const payload = { ...GOOD.summary, boxscore: { players: [team(GOOD.game.homeId, "1", 112), team(GOOD.game.awayId, "2", 95)] } };
    const broken = new Map<string, FlowDay>();
    broken.set = () => {
      throw new Error("no room");
    };
    const run = await collectPlayerGames(new Map(), [GOOD.game], async () => payload, {
      onSummary: (game, body) => void addFlowFromSummary(broken, game, body, undefined),
    });
    expect(run.added).toEqual([GOOD.game.id]);
    expect(run.summaryProblems).toEqual([{ gameId: GOOD.game.id, problem: "no room" }]);
  });
});

describe("the backfill", () => {
  const first = "2026-11-01";
  const games = Array.from({ length: 30 }, (_, at) => copyOf(`g${String(at).padStart(2, "0")}`, addDays(first, at)));
  const slate = "2026-12-23";
  const base = () => ({ flowDays: new Map<string, FlowDay>(), stintDays: null, playerDays: playersOf(games), games, slate, deadline: Date.now() + 60_000 });

  it("asks for nothing when the run seals, a game is about to tip or the run's requests are spent", () => {
    const scheduled = (tipUtc: string): SeasonGame => copyOf("next", "2026-12-23", { status: "scheduled", homeScore: null, awayScore: null, tipUtc });
    const quiet = { seals: 0, games: [...games, scheduled("2026-12-24T00:00Z")], nowIso: "2026-12-23T18:00:00Z", requestsLeft: 40 };
    expect(FLOW_BACKFILL_PER_RUN).toBe(10);
    expect(flowBackfillCap(quiet)).toBe(10);
    expect(flowBackfillCap({ ...quiet, seals: 1 })).toBe(0);
    expect(flowBackfillCap({ ...quiet, requestsLeft: 4 })).toBe(4);
    expect(flowBackfillCap({ ...quiet, requestsLeft: 0 })).toBe(0);
    expect(flowBackfillCap({ ...quiet, requestsLeft: -3 })).toBe(0);
    expect(flowBackfillCap({ ...quiet, nowIso: "2026-12-23T22:44:00Z" })).toBe(10);
    expect(flowBackfillCap({ ...quiet, nowIso: "2026-12-23T22:45:00Z" })).toBe(0);
    // Past its time and still not under way: it may tip, unsealed, at any moment.
    expect(flowBackfillCap({ ...quiet, nowIso: "2026-12-24T00:30:00Z" })).toBe(0);
    expect(flowBackfillCap({ ...quiet, nowIso: "2026-12-24T02:00:00Z" })).toBe(10);
  });

  it("gives every game its coarser line without a request, then reads plays newest first up to the cap", async () => {
    const asked: string[] = [];
    const input = { ...base(), stintDays: stintDaysOf(games) };
    const run = await backfillFlows({ ...input, maxRequests: 4, fetchJson: async (url) => (asked.push(url.split("=").at(-1)!), GOOD.summary) });
    expect(asked).toEqual(["g29", "g28", "g27", "g26"]);
    expect(run).toMatchObject({ seeded: 30, requests: 4, read: asked, rejected: [], failed: [], waiting: 26 });
    expect(run.changedDates.size).toBe(30);
    const sources = games.map((game) => input.flowDays.get(game.etDate)!.games[game.id].source);
    expect(sources.filter((source) => source === "stints")).toHaveLength(26);
    // The next run goes on from there and seeds nothing twice.
    const next = await backfillFlows({ ...input, maxRequests: 40, fetchJson: async () => GOOD.summary });
    expect(next).toMatchObject({ seeded: 0, requests: 26, waiting: 0 });
    const done = await backfillFlows({ ...input, maxRequests: 40, fetchJson: async () => GOOD.summary });
    expect(done).toMatchObject({ requests: 0, waiting: 0 });
    expect(done.changedDates.size).toBe(0);
  });

  it("starts nothing after its deadline or without a budget, and gives up when ESPN does not answer", async () => {
    let asked = 0;
    const failing = async () => {
      asked += 1;
      throw new Error("HTTP 503");
    };
    expect((await backfillFlows({ ...base(), maxRequests: 10, deadline: Date.now() - 1, fetchJson: failing })).requests).toBe(0);
    expect((await backfillFlows({ ...base(), maxRequests: 0, fetchJson: failing })).requests).toBe(0);
    expect(asked).toBe(0);
    let clock = 0;
    const slow = await backfillFlows({ ...base(), maxRequests: 10, deadline: 20_000, now: () => clock, fetchJson: async () => ((clock += 8_000), GOOD.summary) });
    expect(slow.requests).toBe(3);
    const down = await backfillFlows({ ...base(), maxRequests: 10, fetchJson: failing });
    expect(down).toMatchObject({ requests: 3, read: [], waiting: 30 });
    expect(down.failed).toHaveLength(3);
    expect(down.changedDates.size).toBe(0);
  });

  it("asks for a refused game again from the day after, three times in all, after every other", async () => {
    const refused = { ...REFUSED.game };
    const input = { ...base(), games: [refused], playerDays: playersOf([refused]) };
    let asked = 0;
    const read = (on: string) => backfillFlows({ ...input, slate: on, maxRequests: 10, fetchJson: async () => ((asked += 1), REFUSED.summary) });
    expect((await read(refused.etDate)).rejected).toEqual([{ gameId: refused.id, reason: "score: ends 102-97, final 102-99" }]);
    await read(refused.etDate);
    expect(asked).toBe(1);
    for (let day = 1; day <= 5; day += 1) await read(addDays(refused.etDate, day));
    expect(asked).toBe(FLOW_MAX_TRIES);
    expect(input.flowDays.get(refused.etDate)!.games[refused.id].tries).toBe(FLOW_MAX_TRIES);
    // Beside games not read yet, one that was refused waits for them.
    const order: string[] = [];
    const both = { ...input, games: [games[0], refused], playerDays: playersOf([games[0], refused]), flowDays: new Map<string, FlowDay>() };
    addFlowFromSummary(both.flowDays, refused, REFUSED.summary, undefined);
    await backfillFlows({ ...both, slate, maxRequests: 10, fetchJson: async (url) => (order.push(url.split("=").at(-1)!), GOOD.summary) });
    expect(order).toEqual([games[0].id, refused.id]);
  });

  it("reads a game again when ESPN corrected its final, and leaves games without player lines alone", async () => {
    const flowDays = new Map<string, FlowDay>();
    const old = { ...GOOD.game, homeScore: 111 };
    flowDays.set(old.etDate, { version: 1, etDate: old.etDate, columns: ["second", "away", "home"], games: { [old.id]: { ...addFlowFromSummary(new Map(), GOOD.game, GOOD.summary, undefined), homeScore: 111 } } });
    const run = await backfillFlows({ ...base(), flowDays, games: [GOOD.game, copyOf("nolines", "2026-12-20")], playerDays: playersOf([GOOD.game]), maxRequests: 10, fetchJson: async () => GOOD.summary });
    expect(run.read).toEqual([GOOD.game.id]);
    expect(flowDays.get(GOOD.game.etDate)!.games[GOOD.game.id].homeScore).toBe(112);
  });

  it("never throws, whatever it is given", async () => {
    const stintDays = new Map([[games[0].etDate, { version: 1, etDate: games[0].etDate, games: { [games[0].id]: { homeScore: 112, awayScore: 95, stints: ["x"] } } } as unknown as StintDay]]);
    const run = await backfillFlows({ ...base(), games: [games[0]], stintDays, maxRequests: 10, fetchJson: async () => "not a summary" });
    expect(run.failed[0].gameId).toBe(games[0].id);
    expect(run.changedDates).toEqual(new Set());
  });
});

describe("the files", () => {
  const dayOf = (game: SeasonGame, summary: unknown): FlowDay => {
    const days = new Map<string, FlowDay>();
    addFlowFromSummary(days, game, summary, undefined);
    return days.get(game.etDate)!;
  };
  const good = () => dayOf(GOOD.game, GOOD.summary);
  const date = GOOD.game.etDate;

  it("are written as they are read back, in one line", () => {
    expect(writeFlowDays(live, LABEL, new Map([[date, good()]]), [date])).toEqual({ written: 1, problems: [] });
    const text = fs.readFileSync(file(date), "utf-8");
    expect(text.trim().split("\n")).toHaveLength(1);
    const { days, unusable, problems } = loadFlowDays(live, LABEL);
    expect([unusable, problems]).toEqual([[], []]);
    expect(days.get(date)).toEqual(JSON.parse(JSON.stringify(good())));
  });

  it("that would not pass their check are not written, and leave the last good one", () => {
    writeFlowDays(live, LABEL, new Map([[date, good()]]), [date]);
    const before = fs.readFileSync(file(date), "utf-8");
    const bad = good();
    (bad.games[GOOD.game.id] as StoredFlowGame).homeScore = 113;
    const run = writeFlowDays(live, LABEL, new Map([[date, bad]]), [date]);
    expect(run.written).toBe(0);
    expect(run.problems[0]).toMatch(/not written: flow of game 401910162: score: ends 95-112, final 95-113/);
    expect(fs.readFileSync(file(date), "utf-8")).toBe(before);
  });

  it("that cannot be written cost a line in the log, not the run", () => {
    // A directory where the file should be: the write fails, and what is there is removed.
    fs.mkdirSync(file(date), { recursive: true });
    const other = copyOf("other", "2026-12-20");
    const run = writeFlowDays(live, LABEL, new Map([[date, good()], [other.etDate, dayOf(other, GOOD.summary)]]), [other.etDate, date]);
    expect(run.written).toBe(1);
    expect(run.problems).toHaveLength(1);
    expect(fs.existsSync(file(date))).toBe(false);
    fs.rmSync(path.join(live, "flow"), { recursive: true });
    fs.writeFileSync(path.join(live, "flow"), "in the way");
    expect(writeFlowDays(live, LABEL, new Map([[date, good()]]), [date])).toMatchObject({ written: 0, problems: [expect.stringMatching(/not written/)] });
    expect(loadFlowDays(live, LABEL).days.size).toBe(0);
    expect(listedFlowFiles(live, LABEL).files.size).toBe(0);
  });

  it("that are damaged on disk are dropped, named and replaced", () => {
    writeFlowDays(live, LABEL, new Map([[date, good()]]), [date]);
    fs.writeFileSync(file("2026-12-20"), "{ half");
    fs.writeFileSync(file("2026-12-19"), JSON.stringify({ ...good(), games: {} }));
    const loaded = loadFlowDays(live, LABEL);
    expect([...loaded.days.keys()]).toEqual([date]);
    expect(loaded.unusable).toEqual(["2026-12-19.json", "2026-12-20.json"]);
    expect(loaded.problems).toHaveLength(2);
    writeFlowDays(live, LABEL, loaded.days, [], loaded.unusable);
    expect(fs.readdirSync(path.dirname(file(date)))).toEqual([`${date}.json`]);
  });

  it("are in the manifest only when they pass, so none can fail verify:live", () => {
    const season = path.join(live, "ledger");
    fs.mkdirSync(season, { recursive: true });
    fs.writeFileSync(path.join(season, "2027.jsonl"), "");
    fs.mkdirSync(path.join(live, "games"), { recursive: true });
    fs.writeFileSync(path.join(live, "games", "2027.json"), "[]");
    fs.writeFileSync(path.join(live, "state.json"), "{}");
    writeFlowDays(live, LABEL, new Map([[date, good()]]), [date]);
    fs.writeFileSync(file("2026-12-20"), "{ half");
    fs.writeFileSync(path.join(path.dirname(file(date)), "notes.txt"), "x");
    fs.mkdirSync(file("2026-12-18"));
    const manifest = JSON.parse(expectedSiteFiles(live, 2027, LABEL).get("site/manifest.json")!);
    expect(Object.keys(manifest.files).filter((name) => name.startsWith("flow/"))).toEqual([flowDayPath(LABEL, date)]);
    expect(listedFlowFiles(live, LABEL).left.map((entry) => entry.file).sort()).toEqual(["2026-12-18.json", "2026-12-20.json", "notes.txt"]);
    // Neither a model view nor a shadow file, nor under site/, whose unknown files verify:live refuses.
    expect(flowDayPath(LABEL, date).startsWith("site/")).toBe(false);
    expect(isModelViewPath(flowDayPath(LABEL, date), LABEL) || isShadowPath(flowDayPath(LABEL, date), LABEL)).toBe(false);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "log").mockImplementation(() => {});
    expect(() => reportFlowStore(live, LABEL, [{ ...GOOD.game, homeScore: 113 }])).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(4);
  });
});

describe("the pipeline's guards", () => {
  const source = fs.readFileSync(path.join(ROOT, "scripts", "live", "pipeline.ts"), "utf-8");
  const main = source.slice(source.indexOf("async function main()"));
  const calls = ["loadFlowDays(", "addFlowFromSummary(", "backfillFlows(", "writeFlowDays("];

  it("hold every call to the flow code in a try of its own that only notes the problem", () => {
    for (const call of calls) {
      const at = main.search(new RegExp(`(?<!typeof )\\b${call.slice(0, -1)}\\(`));
      expect(at, call).toBeGreaterThan(0);
      const opened = main.lastIndexOf("try {", at);
      const caught = main.indexOf("} catch (error) {", at);
      expect(main.slice(opened, at), call).not.toContain("} catch");
      expect(main.slice(caught, caught + 120), call).toMatch(/^\} catch \(error\) \{\s+noteFlowProblem\(/);
      expect(main.slice(opened, caught), call).not.toContain("throw ");
      expect(main.split(call).length - 1, call).toBeLessThanOrEqual(2);
    }
  });

  it("write the flows after the ledger rows, and before the manifest that lists them", () => {
    const at = (text: string) => {
      expect(main.indexOf(text), text).toBeGreaterThan(0);
      return main.indexOf(text);
    };
    expect(at("LEDGER_PATH,")).toBeLessThan(at("writeFlowDays(LIVE_DIRECTORY"));
    expect(at("writeFlowDays(LIVE_DIRECTORY")).toBeLessThan(at("publishSiteFiles()"));
    // The seals are priced before any of it, and the backfill asks how many there are.
    expect(at("const injurySeals")).toBeLessThan(at("loadFlowDays(LIVE_DIRECTORY"));
    expect(at("seals: referenceSeals.length + injurySeals.length")).toBeGreaterThan(at("backfillFlows("));
  });

  it("leave health.json as it was when nothing went wrong, and open no alert", () => {
    expect(main).toContain("...(flowProblems.length > 0 ? { flowProblem:");
    const workflows = path.join(ROOT, ".github", "workflows");
    for (const name of fs.readdirSync(workflows)) expect(fs.readFileSync(path.join(workflows, name), "utf-8")).not.toContain("flowProblem");
    for (const name of ["watchdog-decision.mjs"]) expect(fs.readFileSync(path.join(ROOT, "scripts", "live", name), "utf-8")).not.toContain("flowProblem");
  });
});
