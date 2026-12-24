// What the pages get (src/lib/live-data/flow-loader.ts): stored flows read at the render's
// commit (`getGameFlows`), a live game's and a just-finished game's plays from ESPN
// (live-flow.ts), one request per game however many ask, and no line, never an error or a wait,
// when anything is missing.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { createServer, type Server } from "node:http";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storedFlowFromSummary } from "@/lib/live-data/espn-flow";
import type { FlowDayView } from "@/lib/live-data/flow-loader";
import { emptyFlowDay } from "@/lib/season/game-flow-store";

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));

const BUNDLED = JSON.parse(fs.readFileSync("data/live/state.json", "utf8"));
const A = "a".repeat(40);
type Fixture = { game: { id: string; etDate: string; tipUtc: string; homeId: string; awayId: string; homeScore: number; awayScore: number }; summary: { header: { competitions: Array<{ status: { type: object } }> }; plays: Array<{ scoringPlay: boolean; period: { number: number }; awayScore: number; homeScore: number }> } };
const fixture = (id: string): Fixture => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "flow", `${id}.json`), "utf-8"));
const GAME = "401910162";
const DATE = "2026-12-21";
const FLOW = `flow/${BUNDLED.seasonLabel}/${DATE}.json`;

const storedDay = () => {
  const { game, summary } = fixture(GAME);
  const day = emptyFlowDay(DATE);
  day.games[GAME] = storedFlowFromSummary(summary, game);
  return JSON.stringify(day);
};
const FORECAST = { homeWinProbability: 0.6, expectedMargin: 3 };

/** One game as the day view has it, trimmed to what the loader reads. */
const dayGame = (extra: Record<string, unknown> = {}) => ({ ...fixture(GAME).game, status: "final", live: null, inGameHomeProbability: null, forecast: FORECAST, ...extra });
const view = (games: object[], extra: Partial<FlowDayView> = {}): FlowDayView => ({ etDate: DATE, todayEtDate: DATE, games: games as never, ...extra });

/** ESPN, answering from a function; everything else goes to the test's own server. */
let espn: (gameId: string, signal: AbortSignal | undefined) => Promise<unknown> | unknown;
let asked: string[];
let server: Server | undefined;
const network = globalThis.fetch;

beforeEach(() => {
  asked = [];
  espn = () => {
    throw new Error("not expected");
  };
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.includes("espn.com")) return network(input, init);
    const id = new URL(url).searchParams.get("event")!;
    asked.push(id);
    const body = await espn(id, init?.signal ?? undefined);
    return body instanceof Response ? body : Response.json(body);
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  server?.closeAllConnections();
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

let served: string[];
/** A publication with these flow files on top of the bundled one; `listed` false leaves them out of the manifest. */
async function publish(flows: Record<string, string>, options: { listed?: boolean; answer?: Record<string, string> } = {}) {
  vi.resetModules();
  served = [];
  const manifest = JSON.parse(fs.readFileSync("data/live/site/manifest.json", "utf8"));
  const files: Record<string, string> = {};
  for (const relative of Object.keys(manifest.files)) files[relative] = fs.readFileSync(`data/live/${relative}`, "utf8");
  files["state.json"] = JSON.stringify({ ...BUNDLED, generatedAt: "2026-12-22T08:00:00Z" });
  if (options.listed !== false) Object.assign(files, flows);
  manifest.files = Object.fromEntries(Object.entries(files).map(([key, value]) => [key, createHash("sha256").update(value).digest("hex")]));
  server = createServer((req, res) => {
    const url = req.url ?? "";
    if (url === "/refs") return res.end(`${A} refs/heads/live-data\n`);
    const relative = url.replace(`/${A}/data/live/`, "");
    served.push(relative);
    if (relative === "site/manifest.json") return res.end(JSON.stringify(manifest));
    const body = options.answer?.[relative] ?? files[relative] ?? flows[relative];
    if (body === undefined) {
      res.statusCode = 404;
      return res.end();
    }
    res.end(body);
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  vi.stubEnv("LIVE_DATA_BASE_URL", `http://127.0.0.1:${port}`);
  vi.stubEnv("LIVE_DATA_REFS_URL", `http://127.0.0.1:${port}/refs`);
  vi.stubEnv("LIVE_DATA_SOURCE", "network");
}
const loader = () => import("@/lib/live-data/flow-loader");
const published = () => import("@/lib/live-data/published");

describe("getGameFlows", () => {
  it("reads one date's file, listed in the manifest, and nothing for a date without one", async () => {
    await publish({ [FLOW]: storedDay() });
    const { getGameFlows } = await published();
    expect(await getGameFlows(DATE)).toEqual(JSON.parse(storedDay()).games);
    expect(await getGameFlows("2026-12-20")).toBeNull();
    expect(await getGameFlows("../state")).toBeNull();
    expect(served.filter((name) => name.startsWith("flow/")).every((name) => name === FLOW)).toBe(true);
  });

  it("does not download the flows with the snapshot every page takes", async () => {
    await publish({ [FLOW]: storedDay() });
    const { getLiveState } = await published();
    expect((await getLiveState()).generatedAt).toBe("2026-12-22T08:00:00Z");
    expect(served).not.toContain(FLOW);
  });

  it.each([
    ["is not listed", { listed: false }],
    ["does not match its hash", { answer: { [FLOW]: "{}" } }],
  ])("is null when the file %s, and the page keeps its snapshot", async (_what, options) => {
    await publish({ [FLOW]: storedDay() }, options as never);
    const { getGameFlows, getLiveState } = await published();
    expect(await getGameFlows(DATE)).toBeNull();
    expect((await getLiveState()).generatedAt).toBe("2026-12-22T08:00:00Z");
  });

  it("is null when a listed file does not pass its check", async () => {
    const bad = JSON.parse(storedDay());
    bad.games[GAME].homeScore = 113;
    await publish({ [FLOW]: JSON.stringify(bad) });
    const { getGameFlows, getLiveState } = await published();
    expect(await getGameFlows(DATE)).toBeNull();
    expect((await getLiveState()).generatedAt).toBe("2026-12-22T08:00:00Z");
  });

  it("is null, without a throw, from the copy bundled with a deployment that has none", async () => {
    vi.resetModules();
    vi.stubEnv("LIVE_DATA_SOURCE", "bundled");
    expect(await (await published()).getGameFlows(DATE)).toBeNull();
  });
});

describe("loadFlows", () => {
  it("draws a stored final from the job's file and asks ESPN nothing", async () => {
    await publish({ [FLOW]: storedDay() });
    const { loadFlows, loadGameFlow } = await loader();
    const flows = await loadFlows(view([dayGame()]));
    expect(flows[GAME]).toMatchObject({ final: true, detail: "scores", now: 2880 });
    expect(flows[GAME].chance[0]).toEqual({ t: 0, home: 0.6 });
    expect(flows[GAME].chance.at(-1)).toEqual({ t: 2880, home: 1 });
    expect(await loadGameFlow(view([dayGame()]), GAME)).toEqual(flows[GAME]);
    expect(await loadGameFlow(view([dayGame()]), "1")).toBeNull();
    expect(asked).toEqual([]);
  });

  it("reads and audits a final the job has not stored yet, once for everyone", async () => {
    await publish({});
    espn = () => fixture(GAME).summary;
    const { loadFlows } = await loader();
    const both = await Promise.all([loadFlows(view([dayGame()])), loadFlows(view([dayGame()]))]);
    expect(both[0][GAME]).toMatchObject({ final: true, detail: "scores" });
    expect(both[1]).toEqual(both[0]);
    expect((await loadFlows(view([dayGame()], { todayEtDate: "2026-12-22" })))[GAME]).toBeDefined();
    expect(asked).toEqual([GAME]);
  });

  it("never asks ESPN for an older day, a game not started, or one that is not in `ids`", async () => {
    await publish({});
    espn = () => fixture(GAME).summary;
    const { loadFlows } = await loader();
    expect(await loadFlows(view([dayGame()], { todayEtDate: "2026-12-23" }))).toEqual({});
    expect(await loadFlows(view([dayGame({ status: "scheduled", homeScore: null, awayScore: null }), dayGame({ status: "postponed" })]))).toEqual({});
    expect(await loadFlows(view([dayGame()]), { ids: [] })).toEqual({});
    expect(await loadFlows(view([dayGame()]), { ids: ["1"] })).toEqual({});
    expect(asked).toEqual([]);
  });

  it("leaves out a game with no number before tip, unless its score is asked for", async () => {
    await publish({ [FLOW]: storedDay() });
    const { loadFlows, loadGameFlow } = await loader();
    const missed = view([dayGame({ forecast: null })]);
    expect(await loadFlows(missed)).toEqual({});
    expect(await loadGameFlow(missed, GAME, { withoutNumber: true })).toMatchObject({ chance: [], final: true });
  });

  it("does not draw a stored flow under another final score", async () => {
    await publish({ [FLOW]: storedDay() });
    const { loadFlows } = await loader();
    expect(await loadFlows(view([dayGame({ homeScore: 113 })], { todayEtDate: "2026-12-25" }))).toEqual({});
  });
});

describe("a game under way", () => {
  const underway = () => {
    const { summary } = fixture(GAME);
    summary.header.competitions[0].status.type = { id: "2", name: "STATUS_IN_PROGRESS", state: "in", completed: false };
    summary.plays = summary.plays.filter((play) => play.period.number <= 2);
    return summary;
  };
  const live = { status: "in-progress", live: { period: 2, clockSeconds: 0, display: "0:00" }, awayScore: 49, homeScore: 63, inGameHomeProbability: 0.83 };

  it("is drawn to where the scoreboard stands, and its plays are kept half a minute", async () => {
    await publish({});
    espn = underway;
    vi.useFakeTimers({ toFake: ["Date"], now: Date.parse("2026-12-22T01:30:00Z") });
    const { loadGameFlow } = await loader();
    const flow = await loadGameFlow(view([dayGame(live)]), GAME);
    expect(flow).toMatchObject({ final: false, detail: "scores", now: 1440, length: 2880, periods: [{ away: 26, home: 32 }, { away: 23, home: 31 }] });
    expect(flow!.chance.at(-1)).toEqual({ t: 1440, home: 0.83 });
    vi.setSystemTime(Date.parse("2026-12-22T01:30:29Z"));
    await loadGameFlow(view([dayGame(live)]), GAME);
    expect(asked).toHaveLength(1);
    vi.setSystemTime(Date.parse("2026-12-22T01:30:31Z"));
    await loadGameFlow(view([dayGame(live)]), GAME);
    expect(asked).toHaveLength(2);
  });

  it.each([
    ["answers with an error", () => new Response("busy", { status: 503 })],
    ["answers with something else", () => ({ plays: "x" })],
    ["cannot be reached", () => Promise.reject(new Error("ECONNRESET"))],
  ])("has no line, and no error, when ESPN %s, and is not asked again at once", async (_what, answer) => {
    await publish({});
    espn = answer;
    const { loadFlows } = await loader();
    expect(await loadFlows(view([dayGame(live)]))).toEqual({});
    expect(await loadFlows(view([dayGame(live)]))).toEqual({});
    expect(asked).toHaveLength(1);
  });

  it("does not hold the page when ESPN hangs: each request ends after 2.5 s and the page waits 3 s in all", async () => {
    await publish({});
    let running = 0;
    let most = 0;
    espn = (_id, signal) =>
      new Promise((_resolve, reject) => {
        running += 1;
        most = Math.max(most, running);
        signal?.addEventListener("abort", () => {
          running -= 1;
          reject(new Error("aborted"));
        });
      });
    const { loadFlows } = await loader();
    const started = Date.now();
    const games = Array.from({ length: 20 }, (_, at) => dayGame({ ...live, id: `g${at}` }));
    expect(await loadFlows(view(games))).toEqual({});
    expect(Date.now() - started).toBeLessThan(3_500);
    expect(most).toBe(6);
    expect(asked.length).toBeLessThanOrEqual(12);
  });
});
