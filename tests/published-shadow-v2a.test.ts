// v2a's published shapes (registration-v2a.md, "Wiring as built"), ported from v2m's (PR #50): its
// shadow file through src/lib/live-data/published.ts, read at the render's commit exactly as v2m's,
// null when absent or bad and never able to cost the published pages their snapshot; and what the
// site shows of it, the /record section and the game page's one in-testing line.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SealRow } from "@/lib/season/types";
import { shadowV2aLines, v2aGameLine } from "@/lib/view/shadow-v2a";

vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("react", () => ({ cache: (fn: unknown) => fn }));

const BUNDLED = JSON.parse(readFileSync("data/live/state.json", "utf8"));
const LABEL: string = BUNDLED.seasonLabel;
const SHADOW = `site/${LABEL}/shadow-v2a.json`;
const V2M_SHADOW = `site/${LABEL}/shadow-v2m.json`;
const A = "a".repeat(40);

const CHARGES = {
  "401": [{ sealKind: "final", runId: "r1", players: [{ athleteId: "3975", name: "Stephen Curry", side: "away", status: "Q", points: 1.21 }] }],
};

/** The job's shape (scripts/live/v2a-shadow/live-v2a.ts, `shadowV2a`). */
const shadow = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    version: 1,
    modelVersion: "live-2026.27-v2a",
    label: "In testing: model v2a (v2m with status weights banded by expected minutes). Not the published forecast.",
    firstEtDate: "2026-12-16",
    stopEtDate: null,
    slate: "2026-12-18",
    record: { modelVersion: "live-2026.27-v2a", sealed: 21, scored: 14, pending: 7, missed: 0, incomplete: 0, brier: 0.2311, logLoss: 0.6512 },
    stageB: null,
    inTesting: CHARGES,
    ...overrides,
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

describe("getShadowV2a", () => {
  it("reads the listed file at the render's commit: the running record and the game page's charges", async () => {
    const p = await serve(publication({ [SHADOW]: shadow() }));
    expect(await p.getShadowV2a()).toEqual({
      modelVersion: "live-2026.27-v2a",
      firstEtDate: "2026-12-16",
      stopEtDate: null,
      slate: "2026-12-18",
      record: { sealed: 21, scored: 14, pending: 7, missed: 0, brier: 0.2311, logLoss: 0.6512 },
      stageB: null,
      inTesting: CHARGES,
    });
    expect(await p.getLiveStateSource()).toBe("network");
  });

  it("reads Stage B in v2a's own words, against v2m; v2m's words are not v2a's", async () => {
    const progress = { firstEtDate: "2026-12-16", lastEtDate: "2027-04-11", registeredGames: 500, counted: 14, blocking: 0, abandoned: 0, completeBy: null, reading: null };
    const formed = {
      ...progress,
      counted: 500,
      completeBy: "games",
      reading: { games: 500, firstGameEtDate: "2026-12-16", lastGameEtDate: "2027-02-12", d: { estimate: 0.0002, lower: -0.002, upper: 0.0024, draws: 10000, dates: 60 }, word: "not worse than v2m over 500 games", prefixRows: 9000 },
    };
    const p = await serve(publication({ [SHADOW]: shadow({ stageB: formed }) }));
    expect((await p.getShadowV2a())?.stageB).toEqual({
      registeredGames: 500,
      counted: 500,
      completeBy: "games",
      reading: { games: 500, estimate: 0.0002, lower: -0.002, upper: 0.0024, word: "not worse than v2m over 500 games" },
    });
    const q = await serve(publication({ [SHADOW]: shadow({ stageB: { ...formed, reading: { ...formed.reading, word: "not worse than v2 over 500 games" } } }) }));
    const bad = await q.getShadowV2a();
    expect(bad?.stageB).toBeNull();
    expect(bad?.record.scored).toBe(14);
  });

  it("drops malformed charges, not the file", async () => {
    const p = await serve(publication({ [SHADOW]: shadow({ inTesting: { "401": [{ sealKind: "final", runId: "r1", players: [{ athleteId: "1", points: -1 }] }] } }) }));
    const read = await p.getShadowV2a();
    expect(read?.inTesting).toEqual({});
    expect(read?.record.scored).toBe(14);
  });

  it("is null when the manifest does not list it, and v2m's file does not stand in for it", async () => {
    const p = await serve(publication({}));
    expect(await p.getShadowV2a()).toBeNull();
    expect((await p.getDelivery()).delivery).toBe("current");
    const q = await serve(publication({ [V2M_SHADOW]: shadow({ modelVersion: "live-2026.27-v2m" }) }));
    expect(await q.getShadowV2a()).toBeNull();
  });

  it.each([
    ["the wrong model", { modelVersion: "live-2026.27-v2m" }],
    ["a negative count", { record: { sealed: 5, scored: -1, pending: 5, missed: 0, brier: null, logLoss: null } }],
    ["a bad first date", { firstEtDate: "Dec 16" }],
    ["a bad stop date", { stopEtDate: "soon" }],
    ["no record", { record: null }],
  ])("is null for a malformed file (%s), and the published pages keep their snapshot", async (_name, overrides) => {
    const p = await serve(publication({ [SHADOW]: shadow(overrides) }));
    expect(await p.getShadowV2a()).toBeNull();
    expect(await p.getLiveStateSource()).toBe("network");
    expect((await p.getDelivery()).delivery).toBe("current");
  });

  it("is null when the file does not match the manifest's hash, without costing the snapshot", async () => {
    const published = publication({ [SHADOW]: shadow() });
    const p = await serve(published, { [SHADOW]: shadow({ slate: "2026-12-19" }) });
    expect(await p.getShadowV2a()).toBeNull();
    expect((await p.getLiveState()).generatedAt).toBe("2026-11-21T08:00:00Z");
    expect((await p.getDelivery()).delivery).toBe("current");
  });

  it("is null from the bundled copy, which has no shadow file", async () => {
    vi.resetModules();
    vi.stubEnv("LIVE_DATA_SOURCE", "bundled");
    const p = await import("@/lib/live-data/published");
    expect(await p.getShadowV2a()).toBeNull();
  });
});

describe("the reader's literals", () => {
  it("equal v2a's registered version and Stage B words", async () => {
    const p = await import("@/lib/live-data/published");
    const { V2A_MODEL_VERSION } = await import("@/lib/season/params-v2a");
    const { V2A_WORDS } = await import("@/lib/season/v2a-readout");
    expect(p.SHADOW_V2A_MODEL_VERSION).toBe(V2A_MODEL_VERSION);
    expect(p.V2A_STAGE_B_WORDS).toEqual(V2A_WORDS);
  });
});

describe("what the site shows of v2a", () => {
  const view = (overrides: Record<string, unknown> = {}) => ({
    modelVersion: "live-2026.27-v2a",
    firstEtDate: "2026-12-16",
    stopEtDate: null,
    slate: "2026-12-18",
    record: { sealed: 21, scored: 14, pending: 7, missed: 0, brier: 0.2311, logLoss: 0.6512 },
    stageB: { registeredGames: 500, counted: 14, completeBy: null, reading: null },
    inTesting: CHARGES,
    ...overrides,
  });

  it("/record: its own numbers and Stage B's progress against v2m, with no word before the reading", () => {
    const lines = shadowV2aLines(view() as never);
    expect(lines?.heading).toBe("In testing: model v2a (v2m with status weights banded by expected minutes)");
    expect(lines?.stageB).toEqual({ progress: "Stage B: 14 of 500 games counted toward v2a's one registered reading, against v2m.", reading: null });
    expect(lines?.notAReading).toMatch(/^Running numbers, not a reading\./);
    expect(shadowV2aLines(null)).toBeNull();
  });

  const shown = (points: number | null, overrides: Partial<SealRow> = {}) =>
    ({
      gameId: "401",
      runId: "r1",
      sealKind: "final",
      drivers: { home: [], away: points === null ? [] : [{ athleteId: "3975", name: "Stephen Curry", status: "Q", points }] },
      ...overrides,
    }) as unknown as SealRow;

  it("the game page: a player whose v2a charge differs from the published seal's by 0.1 points or more", () => {
    expect(v2aGameLine(view() as never, "401", shown(2.0))?.text).toBe(
      "model v2a would charge Stephen Curry (Q) 1.2 points, not 2.0. Not the published forecast.",
    );
    // Not on the published seal at all: charged 0 there.
    expect(v2aGameLine(view() as never, "401", shown(null))?.players).toEqual([{ athleteId: "3975", name: "Stephen Curry", status: "Q", published: 0, v2a: 1.21 }]);
  });

  it("the game page: nothing when the difference is under 0.1, or no v2a seal sits beside the one shown", () => {
    expect(v2aGameLine(view() as never, "401", shown(1.15))).toBeNull();
    expect(v2aGameLine(view() as never, "401", shown(2.0, { runId: "r2" }))).toBeNull();
    expect(v2aGameLine(view() as never, "401", shown(2.0, { sealKind: "morning" }))).toBeNull();
    expect(v2aGameLine(view() as never, "402", shown(2.0, { gameId: "402" }))).toBeNull();
    expect(v2aGameLine(view() as never, "401", undefined)).toBeNull();
    expect(v2aGameLine(null, "401", shown(2.0))).toBeNull();
  });
});
