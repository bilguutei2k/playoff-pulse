// v2m's published shapes through src/lib/live-data/published.ts (registration-v2m.md, "Wiring as
// built"): its shadow file, read at the render's commit exactly as v4's and v5's, null when absent
// or bad and never able to cost the published pages their snapshot; and the player index, read
// with and without the published expected minutes and v2m's in-testing numbers.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));

const BUNDLED = JSON.parse(readFileSync("data/live/state.json", "utf8"));
const LABEL: string = BUNDLED.seasonLabel;
const SHADOW = `site/${LABEL}/shadow-v2m.json`;
const V5_SHADOW = `site/${LABEL}/shadow-v5.json`;
const INDEX = `site/${LABEL}/players/index.json`;
const A = "a".repeat(40);

/** The job's shape (scripts/live/v2m-shadow/live-v2m.ts, `shadowV2m`). */
const shadow = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    version: 1,
    modelVersion: "live-2026.27-v2m",
    label: "In testing: model v2m (v2 with a new rule for expected minutes). Not the published forecast.",
    firstEtDate: "2026-12-12",
    stopEtDate: null,
    slate: "2026-12-14",
    record: { modelVersion: "live-2026.27-v2m", sealed: 21, scored: 14, pending: 7, missed: 0, incomplete: 0, brier: 0.2311, logLoss: 0.6512 },
    ...overrides,
  });

/** A player index entry in the job's shape (src/lib/season/player-stats.ts), trimmed to what the reader checks. */
const entry = (overrides: Record<string, unknown> = {}) => ({
  athleteId: "3975",
  name: "Stephen Curry",
  position: "G",
  teamId: "9",
  teamIds: ["9"],
  games: 18,
  starts: 18,
  didNotPlay: 2,
  perGame: null,
  totals: { fieldGoalsMade: 0, fieldGoalsAttempted: 0, threePointersMade: 0, threePointersAttempted: 0, freeThrowsMade: 0, freeThrowsAttempted: 0 },
  shooting: { fieldGoal: null, threePoint: null, freeThrow: null },
  reportListings: 1,
  reportListingsMissed: 1,
  impact: 2.737,
  score: null,
  scoreShare: null,
  scoreBox: null,
  scoreOnCourt: null,
  lastEtDate: "2026-12-07",
  ...overrides,
});
const index = (players: object[], extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    version: 1,
    season: BUNDLED.season,
    seasonLabel: LABEL,
    throughEtDate: "2026-12-07",
    storedGames: 340,
    impactLabel: "548 impact",
    scoreLabel: "548 score",
    scoreModel: null,
    scoreCheckpoint: null,
    players,
    ...extra,
  });

function publication(extra: Record<string, string>) {
  const manifest = JSON.parse(readFileSync("data/live/site/manifest.json", "utf8"));
  const files: Record<string, string> = {};
  for (const relative of Object.keys(manifest.files)) files[relative] = readFileSync(`data/live/${relative}`, "utf8");
  files["state.json"] = JSON.stringify({ ...BUNDLED, generatedAt: "2026-11-21T08:00:00Z" });
  Object.assign(files, extra);
  manifest.files = Object.fromEntries(Object.entries(files).map(([key, value]) => [key, createHash("sha256").update(value).digest("hex")]));
  return { files, manifest };
}

let server: Server | undefined;
afterEach(async () => {
  server?.closeAllConnections();
  await new Promise<void>((resolve) => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function serve(published: ReturnType<typeof publication>, served: Record<string, string> = {}) {
  vi.resetModules();
  server = createServer((req, res) => {
    const url = req.url ?? "";
    if (url === "/refs") return res.end(`${A} refs/heads/live-data\n`);
    const relative = url.replace(`/${A}/data/live/`, "");
    if (relative === "site/manifest.json") return res.end(JSON.stringify(published.manifest));
    const body = served[relative] ?? published.files[relative];
    if (body === undefined) {
      res.statusCode = 404;
      return res.end();
    }
    res.end(body);
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test port");
  vi.stubEnv("LIVE_DATA_BASE_URL", `http://127.0.0.1:${address.port}`);
  vi.stubEnv("LIVE_DATA_REFS_URL", `http://127.0.0.1:${address.port}/refs`);
  vi.stubEnv("LIVE_DATA_SOURCE", "network");
  return import("@/lib/live-data/published");
}

describe("getShadowV2m", () => {
  it("reads the listed file at the render's commit and keeps only the running record", async () => {
    const p = await serve(publication({ [SHADOW]: shadow() }));
    expect(await p.getShadowV2m()).toEqual({
      modelVersion: "live-2026.27-v2m",
      firstEtDate: "2026-12-12",
      stopEtDate: null,
      slate: "2026-12-14",
      record: { sealed: 21, scored: 14, pending: 7, missed: 0, brier: 0.2311, logLoss: 0.6512 },
      stageB: null,
    });
    expect(await p.getLiveStateSource()).toBe("network");
  });

  it("reads Stage B's progress, and its reading once formed; a malformed part is dropped, not the file", async () => {
    const progress = { firstEtDate: "2026-12-12", lastEtDate: "2027-04-11", registeredGames: 500, counted: 14, blocking: 0, abandoned: 0, completeBy: null, reading: null };
    const p = await serve(publication({ [SHADOW]: shadow({ stageB: progress }) }));
    expect((await p.getShadowV2m())?.stageB).toEqual({ registeredGames: 500, counted: 14, completeBy: null, reading: null });
    const formed = {
      ...progress,
      counted: 500,
      completeBy: "games",
      reading: { games: 500, firstGameEtDate: "2026-12-12", lastGameEtDate: "2027-02-08", d: { estimate: 0.0002, lower: -0.002, upper: 0.0024, draws: 10000, dates: 60 }, word: "not worse than v2 over 500 games", prefixRows: 9000 },
    };
    const q = await serve(publication({ [SHADOW]: shadow({ stageB: formed }) }));
    expect((await q.getShadowV2m())?.stageB).toEqual({
      registeredGames: 500,
      counted: 500,
      completeBy: "games",
      reading: { games: 500, estimate: 0.0002, lower: -0.002, upper: 0.0024, word: "not worse than v2 over 500 games" },
    });
    const r = await serve(publication({ [SHADOW]: shadow({ stageB: { ...formed, reading: { ...formed.reading, word: "better than v2" } } }) }));
    const bad = await r.getShadowV2m();
    expect(bad?.stageB).toBeNull();
    expect(bad?.record.scored).toBe(14);
  });

  it("keeps the stop switch's date", async () => {
    const p = await serve(publication({ [SHADOW]: shadow({ stopEtDate: "2027-01-05" }) }));
    expect((await p.getShadowV2m())?.stopEtDate).toBe("2027-01-05");
  });

  it("is null when the manifest does not list it, and v5's file does not stand in for it", async () => {
    const p = await serve(publication({}));
    expect(await p.getShadowV2m()).toBeNull();
    expect((await p.getDelivery()).delivery).toBe("current");
    const q = await serve(publication({ [V5_SHADOW]: shadow({ modelVersion: "live-2026.27-v5" }) }));
    expect(await q.getShadowV2m()).toBeNull();
  });

  it.each([
    ["the wrong model", { modelVersion: "live-2026.27-v2" }],
    ["a negative count", { record: { sealed: 5, scored: -1, pending: 5, missed: 0, brier: null, logLoss: null } }],
    ["a bad first date", { firstEtDate: "Dec 12" }],
    ["a bad stop date", { stopEtDate: "soon" }],
    ["no record", { record: null }],
  ])("is null for a malformed file (%s), and the published pages keep their snapshot", async (_name, overrides) => {
    const p = await serve(publication({ [SHADOW]: shadow(overrides) }));
    expect(await p.getShadowV2m()).toBeNull();
    expect(await p.getLiveStateSource()).toBe("network");
    expect((await p.getDelivery()).delivery).toBe("current");
  });

  it("is null when the file does not match the manifest's hash, without costing the snapshot", async () => {
    const published = publication({ [SHADOW]: shadow() });
    const p = await serve(published, { [SHADOW]: shadow({ slate: "2026-12-15" }) });
    expect(await p.getShadowV2m()).toBeNull();
    expect((await p.getLiveState()).generatedAt).toBe("2026-11-21T08:00:00Z");
    expect((await p.getDelivery()).delivery).toBe("current");
  });

  it("is null from the bundled copy, which has no shadow file", async () => {
    vi.resetModules();
    vi.stubEnv("LIVE_DATA_SOURCE", "bundled");
    const p = await import("@/lib/live-data/published");
    expect(await p.getShadowV2m()).toBeNull();
  });
});

describe("the player index with and without the new fields", () => {
  it("reads an index written before them: no expected minutes, no in-testing numbers", async () => {
    const p = await serve(publication({ [INDEX]: index([entry()]) }));
    const read = await p.getPlayerIndex();
    expect(read?.players[0].impact).toBe(2.737);
    expect(read?.players[0].expectedMinutes).toBeUndefined();
    expect(read?.players[0].inTesting).toBeUndefined();
    expect(read?.inTestingModel).toBeUndefined();
  });

  it("reads the published expected minutes alone (outside v2m's dates)", async () => {
    const p = await serve(publication({ [INDEX]: index([entry({ expectedMinutes: 25.7 }), entry({ athleteId: "9", name: "Nobody", impact: null, expectedMinutes: null })]) }));
    const read = await p.getPlayerIndex();
    expect(read?.players.map((player) => player.expectedMinutes)).toEqual([25.7, null]);
    expect(read?.inTestingModel).toBeUndefined();
  });

  it("reads v2m's numbers beside them", async () => {
    const players = [entry({ expectedMinutes: 25.7, inTesting: { expectedMinutes: 30.9, impact: 3.292 } }), entry({ athleteId: "9", name: "Nobody", impact: null, expectedMinutes: null, inTesting: null })];
    const p = await serve(publication({ [INDEX]: index(players, { inTestingModel: "live-2026.27-v2m" }) }));
    const read = await p.getPlayerIndex();
    expect(read?.inTestingModel).toBe("live-2026.27-v2m");
    expect(read?.players.map((player) => player.inTesting)).toEqual([{ expectedMinutes: 30.9, impact: 3.292 }, null]);
  });

  it.each([
    ["negative in-testing impact", { expectedMinutes: 25.7, inTesting: { expectedMinutes: 30.9, impact: -1 } }],
    ["in-testing numbers without minutes", { inTesting: { impact: 3.2 } }],
    ["negative expected minutes", { expectedMinutes: -2 }],
  ])("does not accept an index with %s: the bundled copy, which has none, stands in", async (_name, overrides) => {
    const p = await serve(publication({ [INDEX]: index([entry(overrides)], { inTestingModel: "live-2026.27-v2m" }) }));
    expect(await p.getPlayerIndex()).toBeNull();
    const q = await serve(publication({ [INDEX]: index([entry()], { inTestingModel: "live-2026.27-v2m" }) }));
    expect((await q.getPlayerIndex())?.players).toHaveLength(1);
  });
});
