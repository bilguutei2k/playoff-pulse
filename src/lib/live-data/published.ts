// The one way the site reads what the live job publishes (data/live/**). The job commits
// its data to the `live-data` branch, which Vercel never deploys (vercel.json), and pages
// render at request time (`await connection()` in src/app/layout.tsx) and read that
// branch's files over HTTPS as they render. Scripts keep reading the filesystem.
//
// Freshness. raw.githubusercontent.com caches a branch URL for five minutes and ignores
// query strings, so a cache buster does not work (measured 2026-11-03). Each render
// therefore resolves the data branch's head commit from git's public smart-HTTP ref
// advertisement (`/info/refs?service=git-upload-pack`, the request behind `git ls-remote`;
// not the rate-limited REST API), kept 15 seconds per server instance, and reads every
// file at that commit. A commit URL is new to the CDN and never changes, so a render sees
// a commit once its snapshot (below) is assembled, and every file it reads comes from that
// one commit.
//
// Caching. Files are kept in Next's data cache under the content hash the job's manifest
// lists (data/live/site/manifest.json), so an unchanged file is stored once rather than
// once per commit. Items above 2 MB cannot be cached; the ledger passes that during the
// season, so the site reads the job's compact day and month files instead of the ledger
// (src/lib/season/site-files.ts).
//
// Snapshots, the unit of fallback. React renders a page's readers independently, so a
// file failing after another was already shown cannot be undone. Before a render sees any
// value, therefore, every manifest artifact this deployment reads (state, games, day and
// month files, model views) is downloaded at the pinned commit, checked against its
// manifest hash and validated. A server instance downloads all of them once (about 2 MB
// and 40 files on 2026-11-06, growing with the season) and afterwards only the ones whose
// hash changed; each read is retried once. Artifacts this deployment does not read are
// skipped, so a newer job can add files without breaking an older deployment.
//
// Failure. If the head, the manifest or any artifact cannot be read or validated, the
// render uses the last complete snapshot this server instance assembled (an older commit,
// coherent, shown with its own timestamp), or, when it has none, the copy bundled at build
// time from main for every file: ledger-derived files are rebuilt from the bundled ledger,
// and main's copy has no model views, so those are absent. A render never combines files
// from two commits. A failed commit is tried again after 15 seconds. Main's data/live
// stopped at the cutover to live-data, so the bundled copy only gets older: pages say when
// they show it (`getDelivery`), and /api/live/health reports the head, the commit
// served, why they differ, and the same `delivery`. Nothing here throws to a page.
//
// Delivery, what a reader is told about the copy a render shows (`getDelivery`):
// "current" when it is the data branch's head; "older" when it is the last complete snapshot
// of an older commit (the head failed or is unknown); "stored" when it is the copy bundled
// at build time, including under LIVE_DATA_SOURCE=bundled. NBA reports are read from the
// bundled copy only (`getReportDay`).
//
// Environment overrides: LIVE_DATA_BASE_URL (raw base, default the repository on
// raw.githubusercontent.com), LIVE_DATA_REFS_URL (the ref advertisement), LIVE_DATA_BRANCH
// (default live-data), and LIVE_DATA_SOURCE=bundled to read only the bundled copies, e.g.
// for local pipeline work.

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import bundledStateJson from "../../../data/live/state.json";
import { flowDayProblems, type FlowDay, type StoredFlowGame } from "@/lib/season/game-flow-store";
import type { LiveReportDay } from "@/lib/season/live-reports";
import { parseOddsHistory, type OddsHistoryFile } from "@/lib/season/odds-history";
import { V4_MODEL_VERSION } from "@/lib/season/params-v4";
import { V5_MODEL_VERSION } from "@/lib/season/params-v5";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { SCORE_LABEL, SCORE_LABEL_BOX, type PlayerIndexFile, type TeamPlayersFile } from "@/lib/season/player-stats";
import type { ProjectionsFile, TeamInjuriesFile } from "@/lib/season/projections";
import {
  deriveSiteFiles,
  flowDayPath,
  manifestMonthPaths,
  SITE_MANIFEST_PATH,
  siteDayPath,
  siteOddsHistoryPath,
  sitePlayerIndexPath,
  siteProjectionsPath,
  siteTeamInjuriesPath,
  siteTeamPlayersPath,
  type DaySealsFile,
  type MonthRowsFile,
  type SiteManifest,
} from "@/lib/season/site-files";
import { upgradeLiveState } from "@/lib/season/state-schema";
import type { LedgerRow, LiveState, SealRow, SeasonGame } from "@/lib/season/types";

const REPOSITORY = "bilguutei2k/playoff-pulse";
/** The branch the live job commits data to. */
export const DATA_BRANCH = process.env.LIVE_DATA_BRANCH ?? "live-data";
/** Read instead while the data branch does not exist yet (before the cutover). */
const FALLBACK_BRANCH = "main";
const RAW_BASE = (process.env.LIVE_DATA_BASE_URL ?? `https://raw.githubusercontent.com/${REPOSITORY}`).replace(/\/+$/, "");
const REFS_URL = process.env.LIVE_DATA_REFS_URL ?? `https://github.com/${REPOSITORY}.git/info/refs?service=git-upload-pack`;
const BUNDLED_ONLY = process.env.LIVE_DATA_SOURCE === "bundled";

/** How long one server instance reuses the data branch's head commit before asking again. */
const HEAD_TTL_MS = 15_000;
const REFS_TIMEOUT_MS = 3_000;
const FILE_TIMEOUT_MS = 6_000;
/** A display-only file a page can do without gets less time (`getGameFlows`). */
const OPTIONAL_FILE_TIMEOUT_MS = 2_500;
/** Next's data cache refuses larger items; such a file is still read, just not cached. */
export const DATA_CACHE_ITEM_LIMIT_BYTES = 2 * 1024 * 1024;
const MAX_DOWNLOAD_BYTES = 32 * 1024 * 1024;
/** Parsed files kept per server instance, by content hash or commit. */
const MEMO_LIMIT = 48;
/** Parallel downloads while a snapshot is assembled, and tries per artifact. */
const SNAPSHOT_CONCURRENCY = 6;
const SNAPSHOT_ATTEMPTS = 2;
/** How long a commit whose snapshot failed is not tried again on this instance. */
const SNAPSHOT_RETRY_MS = 15_000;

const LIVE_DIRECTORY = path.join(process.cwd(), "data", "live");

export type DataVia = "network" | "bundled";
/** Which copy a render shows: the head, an older complete snapshot, or the bundled copy. */
export type Delivery = "current" | "older" | "stored";

type NetworkSource = {
  kind: "network";
  /** The commit every file of this render is read at, or the branch if it is unknown. */
  ref: string;
  /** The branch the commit is the head of. */
  branch: string;
  commit: string | null;
  manifest: SiteManifest | null;
  /** Validated text of every artifact this deployment reads, by path under data/live. */
  snapshot?: ReadonlyMap<string, string>;
} & Selection;
/**
 * Set on a render's source: the data branch's head when this render resolved it (null if
 * unknown) and, when the render does not show that head, why.
 */
type Selection = { head?: string | null; problem?: string | null };
type Source = NetworkSource | ({ kind: "bundled" } & Selection);

class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    url: string,
  ) {
    super(`HTTP ${status} for ${url}`);
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sha256(content: Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

/**
 * A GET that Next does not track. Pages render at request time anyway (src/app/layout.tsx);
 * this keeps these reads out of Next's patched `fetch` and its data cache, which the
 * content-hash cache above replaces.
 */
function httpGet(url: string, timeoutMs: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const client = url.startsWith("http:") ? http : https;
    const request = client.get(url, { headers: { "user-agent": "548-site" } }, (response) => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new HttpStatusError(response.statusCode ?? 0, url));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_DOWNLOAD_BYTES) request.destroy(new Error(`${url} is larger than ${MAX_DOWNLOAD_BYTES} bytes`));
        else chunks.push(chunk);
      });
      response.on("end", () => resolve(Buffer.concat(chunks)));
      response.on("error", reject);
    });
    const timer = setTimeout(() => request.destroy(new Error(`${url} timed out after ${timeoutMs} ms`)), timeoutMs);
    request.on("close", () => clearTimeout(timer));
    request.on("error", reject);
  });
}

const memo = new Map<string, Promise<unknown>>();

/** One load per key per server instance; failures are forgotten so the next render retries. */
function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit) {
    memo.delete(key);
    memo.set(key, hit);
    return hit as Promise<T>;
  }
  const promise = load();
  memo.set(key, promise);
  promise.catch(() => memo.delete(key));
  while (memo.size > MEMO_LIMIT) memo.delete(memo.keys().next().value as string);
  return promise;
}

// ---------------------------------------------------------------------------------------
// Validation. A file that does not look like what the job writes is a failed fetch.

type UnknownRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";
const isProbability = (value: unknown) => typeof value === "number" && value >= 0 && value <= 1;

function isSealRow(row: UnknownRecord): boolean {
  return (
    row.type === "seal" &&
    isString(row.gameId) &&
    isString(row.etDate) &&
    isString(row.tipUtc) &&
    isString(row.modelVersion) &&
    isString(row.homeId) &&
    isString(row.awayId) &&
    isProbability(row.homeWinProbability)
  );
}

function isLedgerRow(row: unknown): row is LedgerRow {
  if (!isRecord(row) || !isString(row.gameId)) return false;
  if (row.type === "seal") return isSealRow(row);
  if (row.type === "result") return typeof row.homeScore === "number" && typeof row.awayScore === "number";
  if (row.type === "missed") return isString(row.etDate);
  return false;
}

function isGame(game: unknown): game is SeasonGame {
  return (
    isRecord(game) &&
    isString(game.id) &&
    typeof game.season === "number" &&
    isString(game.etDate) &&
    isString(game.tipUtc) &&
    isString(game.homeId) &&
    isString(game.awayId) &&
    isString(game.status)
  );
}

function parseState(text: string): LiveState {
  const raw: unknown = JSON.parse(text);
  if (
    !isRecord(raw) ||
    typeof raw.season !== "number" ||
    !isString(raw.seasonLabel) ||
    !isString(raw.generatedAt) ||
    !isRecord(raw.forecast) ||
    !Array.isArray(raw.forecast.teams) ||
    !isRecord(raw.seals)
  ) {
    throw new Error("state.json is not a published state");
  }
  return upgradeLiveState(raw);
}

function sortGames(games: SeasonGame[], season: number): SeasonGame[] {
  return games
    .filter((game) => game.season === season)
    .sort((a, b) => Date.parse(a.tipUtc) - Date.parse(b.tipUtc) || a.id.localeCompare(b.id));
}

function parseGames(text: string, season: number): SeasonGame[] {
  const raw: unknown = JSON.parse(text);
  if (!Array.isArray(raw) || !raw.every(isGame)) throw new Error("games file is not a list of games");
  return sortGames(raw, season);
}

function parseLedger(text: string): LedgerRow[] {
  const rows: unknown[] = text
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
  if (!rows.every(isLedgerRow)) throw new Error("ledger has a row that is not a ledger row");
  return rows;
}

function parseDay(text: string, etDate: string): SealRow[] {
  const raw: unknown = JSON.parse(text);
  if (!isRecord(raw) || raw.etDate !== etDate || !Array.isArray(raw.seals)) throw new Error(`day file for ${etDate} is malformed`);
  const seals: unknown[] = raw.seals;
  if (!seals.every((row) => isRecord(row) && isSealRow(row) && row.etDate === etDate)) {
    throw new Error(`day file for ${etDate} has a row that is not one of its seals`);
  }
  return (raw as DaySealsFile).seals;
}

function parseMonth(text: string): LedgerRow[] {
  const raw: unknown = JSON.parse(text);
  if (!isRecord(raw) || !isString(raw.month) || !Array.isArray(raw.rows)) throw new Error("month file is malformed");
  const rows: unknown[] = raw.rows;
  if (!rows.every(isLedgerRow)) throw new Error(`month file ${raw.month} has a row that is not a ledger row`);
  return (raw as MonthRowsFile).rows;
}

function parseManifest(text: string): SiteManifest {
  const raw: unknown = JSON.parse(text);
  if (
    !isRecord(raw) ||
    raw.version !== 1 ||
    typeof raw.season !== "number" ||
    !isString(raw.seasonLabel) ||
    !isRecord(raw.files) ||
    !Object.values(raw.files).every((hash) => isString(hash) && /^[0-9a-f]{64}$/.test(hash))
  ) {
    throw new Error("site manifest is malformed");
  }
  return raw as SiteManifest;
}

/** A model view's common header: version 1 and the season it belongs to. */
function parseView<T>(text: string, what: string, seasonLabel: string, check: (raw: UnknownRecord) => boolean): T {
  const raw: unknown = JSON.parse(text);
  if (!isRecord(raw) || raw.version !== 1 || raw.seasonLabel !== seasonLabel || !check(raw)) {
    throw new Error(`${what} is malformed`);
  }
  return raw as T;
}

const parseProjections = (text: string, label: string) =>
  parseView<ProjectionsFile>(text, "projections", label, (raw) =>
    isString(raw.fromEtDate) &&
    Array.isArray(raw.games) &&
    raw.games.every(
      (game) =>
        isRecord(game) &&
        isString(game.gameId) &&
        isProbability(game.homeWinProbability) &&
        isProbability(game.awayWinProbability) &&
        isRecord(game.basis) &&
        isRecord(game.absencePoints) &&
        isRecord(game.drivers),
    ),
  );

const parseTeamInjuries = (text: string, label: string) =>
  parseView<TeamInjuriesFile>(text, "team injury lists", label, (raw) =>
    Array.isArray(raw.teams) &&
    raw.teams.every((team) => isRecord(team) && isString(team.teamId) && Array.isArray(team.rows) && typeof team.absencePoints === "number"),
  );

/** The odds history, held to every invariant the job checked before publishing it. */
const parseOddsHistoryView = (text: string, label: string) =>
  parseView<OddsHistoryFile>(text, "odds history", label, () => (parseOddsHistory(text, { seasonLabel: label }), true));

const isOptionalScore = (value: unknown) => value === undefined || value === null || (typeof value === "number" && Number.isFinite(value));
const isNonNegative = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0;
/** A model in testing's numbers for one player (registration-v2m.md, "Wiring as built"): absent, null, or both non-negative. */
const isOptionalInTesting = (value: unknown) =>
  value === undefined || value === null || (isRecord(value) && isNonNegative(value.expectedMinutes) && isNonNegative(value.impact));

/**
 * The player index, in any of its three shapes. Files written before the 548 score have no
 * score keys (the bundled copy, and live-data until the job's first run with the score):
 * they read as an index whose scores are all null, with no score model, so pages show a
 * dash. Files written before the on-court part (Stage 2) have the score but no `scoreBox`,
 * `scoreOnCourt` or `scoreCheckpoint`: the score reads as its own box part, with no
 * on-court part, and the box-only label. Stage 2 files carry both parts.
 */
const parsePlayerIndex = (text: string, label: string): PlayerIndexFile => {
  const index = parseView<PlayerIndexFile>(text, "player index", label, (raw) =>
    Array.isArray(raw.players) &&
    (raw.scoreLabel === undefined || isString(raw.scoreLabel)) &&
    (raw.scoreModel === undefined || raw.scoreModel === null || isString(raw.scoreModel)) &&
    raw.players.every(
      (player) =>
        isRecord(player) &&
        isString(player.athleteId) &&
        isString(player.name) &&
        isString(player.teamId) &&
        isOptionalScore(player.score) &&
        isOptionalScore(player.scoreBox) &&
        isOptionalScore(player.scoreOnCourt) &&
        (player.scoreShare === undefined || player.scoreShare === null || isProbability(player.scoreShare)) &&
        (player.expectedMinutes === undefined || player.expectedMinutes === null || isNonNegative(player.expectedMinutes)) &&
        isOptionalInTesting(player.inTesting),
    ) &&
    (raw.scoreCheckpoint === undefined || raw.scoreCheckpoint === null || isString(raw.scoreCheckpoint)) &&
    (raw.inTestingModel === undefined || isString(raw.inTestingModel)),
  );
  const scored = index.scoreModel !== undefined && index.scoreModel !== null;
  const parts = "scoreCheckpoint" in index;
  return {
    ...index,
    scoreLabel: index.scoreLabel ?? (scored && !parts ? SCORE_LABEL_BOX : SCORE_LABEL),
    scoreModel: index.scoreModel ?? null,
    scoreCheckpoint: scored ? (index.scoreCheckpoint ?? null) : null,
    players: index.players.map((player) => {
      const score = scored ? (player.score ?? null) : null;
      return {
        ...player,
        score,
        scoreShare: score !== null ? (player.scoreShare ?? null) : null,
        scoreBox: score !== null ? (player.scoreBox ?? score) : null,
        scoreOnCourt: score !== null ? (player.scoreOnCourt ?? null) : null,
      };
    }),
  };
};

const parseTeamPlayers = (text: string, label: string, teamId: string) =>
  parseView<TeamPlayersFile>(text, `player file for team ${teamId}`, label, (raw) =>
    raw.teamId === teamId &&
    Array.isArray(raw.games) &&
    Array.isArray(raw.players) &&
    raw.players.every((player) => isRecord(player) && isString(player.athleteId) && Array.isArray(player.log) && Array.isArray(player.injuries)),
  );

// ---------------------------------------------------------------------------------------
// The bundled copies: what was in the repository when this deployment was built.

const bundledState: LiveState = upgradeLiveState(bundledStateJson);

const bundledCache = new Map<string, unknown>();

function bundled<T>(key: string, load: () => T, empty: T): T {
  if (bundledCache.has(key)) return bundledCache.get(key) as T;
  let value = empty;
  try {
    value = load();
  } catch (error) {
    console.error(`[live-data] bundled ${key} unreadable`, describe(error));
  }
  bundledCache.set(key, value);
  return value;
}

function bundledFile(relative: string): string | null {
  const file = path.join(LIVE_DIRECTORY, relative);
  return existsSync(file) ? readFileSync(file, "utf8") : null;
}

function bundledGames(season: number): SeasonGame[] {
  return bundled(`games/${season}`, () => {
    const text = bundledFile(`games/${season}.json`);
    return text ? parseGames(text, season) : [];
  }, []);
}

function bundledLedger(seasonLabel: string): LedgerRow[] {
  return bundled(`ledger/${seasonLabel}`, () => {
    const text = bundledFile(`ledger/${seasonLabel}.jsonl`);
    return text ? parseLedger(text) : [];
  }, []);
}

function bundledSiteFiles(seasonLabel: string) {
  return bundled(`site/${seasonLabel}`, () => deriveSiteFiles(bundledLedger(seasonLabel)), {
    days: new Map<string, DaySealsFile>(),
    months: new Map<string, MonthRowsFile>(),
  });
}

// ---------------------------------------------------------------------------------------
// The network source for one render.

type Head = { branch: string; commit: string | null };
let head: { at: number; value: Promise<Head> } | null = null;

/** A branch's head in a smart-HTTP ref advertisement (pkt-lines "<sha> refs/heads/<name>"). */
export function advertisedHead(advertisement: string, branch: string): string | null {
  const escaped = branch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`([0-9a-f]{40}) refs/heads/${escaped}(?=[\\n\\0])`).exec(advertisement);
  return match ? match[1] : null;
}

/** The data branch's head, or main's before the data branch exists. One request gives both. */
async function fetchHead(): Promise<Head> {
  const text = (await httpGet(REFS_URL, REFS_TIMEOUT_MS)).toString("utf8");
  for (const branch of [DATA_BRANCH, FALLBACK_BRANCH]) {
    const commit = advertisedHead(text, branch);
    if (commit) return { branch, commit };
  }
  throw new Error(`neither refs/heads/${DATA_BRANCH} nor refs/heads/${FALLBACK_BRANCH} is advertised`);
}

function currentHead(): Promise<Head> {
  const now = Date.now();
  if (!head || now - head.at > HEAD_TTL_MS) {
    head = {
      at: now,
      value: fetchHead().catch((error) => {
        console.error(`[live-data] head of ${DATA_BRANCH} unknown:`, describe(error));
        return { branch: DATA_BRANCH, commit: null };
      }),
    };
  }
  return head.value;
}

/**
 * Reads one published file at the render's commit. With a manifest hash, the parsed file
 * is cached under that hash and the download must match it; at a known commit without
 * one, under the commit; at the branch URL (commit unknown), only briefly in memory.
 */
function fetchPublished<T>(source: NetworkSource, relative: string, parse: (text: string) => T, timeoutMs = FILE_TIMEOUT_MS): Promise<T> {
  if (source.snapshot) {
    const text = source.snapshot.get(relative);
    if (text === undefined) return Promise.reject(new Error(`Unlisted snapshot file: ${relative}`));
    return Promise.resolve(parse(text));
  }
  const hash = source.commit ? (source.manifest?.files[relative] ?? null) : null;
  const url = `${RAW_BASE}/${source.ref}/data/live/${relative}`;
  const download = async (): Promise<T> => {
    const body = await httpGet(url, timeoutMs);
    if (hash && sha256(body) !== hash) throw new Error(`${relative} at ${source.ref} does not match the manifest`);
    if (body.length > DATA_CACHE_ITEM_LIMIT_BYTES) {
      console.warn(`[live-data] ${relative} is ${body.length} bytes, over the data cache's item limit; it is read on every render`);
    }
    return parse(body.toString("utf8"));
  };
  if (hash) return remember(`snapshot-v2:sha256:${hash}`, () => unstable_cache(download, ["live-data-snapshot-v2", relative, hash], { revalidate: false })());
  if (source.commit) {
    const commit = source.commit;
    return remember(`snapshot-v2:${commit}:${relative}`, () => unstable_cache(download, ["live-data-snapshot-v2", relative, commit], { revalidate: false })());
  }
  return remember(`${source.ref}:${relative}:${Math.floor(Date.now() / HEAD_TTL_MS)}`, download);
}

async function loadManifest(ref: string, branch: string, commit: string | null): Promise<SiteManifest | null> {
  const source: NetworkSource = { kind: "network", ref, branch, commit, manifest: null };
  try {
    return await fetchPublished(source, SITE_MANIFEST_PATH, parseManifest);
  } catch (error) {
    // Without a readable manifest no snapshot can be assembled at this commit.
    if (!(error instanceof HttpStatusError && error.status === 404)) {
      console.error("[live-data] site manifest unavailable:", describe(error));
    }
    return null;
  }
}

type Snapshot = NetworkSource & { commit: string; manifest: SiteManifest; snapshot: ReadonlyMap<string, string> };

/** The check for an artifact this deployment reads, or null for one it never reads. */
function artifactCheck(relative: string, manifest: SiteManifest): ((text: string) => unknown) | null {
  const label = manifest.seasonLabel;
  const name = path.basename(relative, ".json");
  if (relative === "state.json") {
    return (text) => {
      const state = parseState(text);
      if (state.season !== manifest.season || state.seasonLabel !== label) throw new Error("state.json is not the manifest's season");
    };
  }
  if (relative === `games/${manifest.season}.json`) return (text) => parseGames(text, manifest.season);
  if (relative.startsWith(`site/${label}/days/`)) return (text) => parseDay(text, name);
  if (relative.startsWith(`site/${label}/months/`)) return parseMonth;
  if (relative === siteProjectionsPath(label)) return (text) => parseProjections(text, label);
  if (relative === siteTeamInjuriesPath(label)) return (text) => parseTeamInjuries(text, label);
  if (relative === sitePlayerIndexPath(label)) return (text) => parsePlayerIndex(text, label);
  if (relative === siteOddsHistoryPath(label)) return (text) => parseOddsHistoryView(text, label);
  if (relative.startsWith(`site/${label}/players/teams/`)) return (text) => parseTeamPlayers(text, label, name);
  return null;
}

async function withRetry<T>(load: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      if (attempt >= SNAPSHOT_ATTEMPTS) throw error;
    }
  }
}

/**
 * Every artifact this deployment reads at one commit, validated, or a rejection. Files
 * whose hash matches `previous` are taken from it rather than downloaded again.
 */
async function assembleSnapshot(branch: string, commit: string, previous: Snapshot | null): Promise<Snapshot> {
  const manifest = await loadManifest(commit, branch, commit);
  if (!manifest) throw new Error(`no readable site manifest at ${commit}`);
  for (const required of ["state.json", `games/${manifest.season}.json`]) {
    if (!(required in manifest.files)) throw new Error(`the manifest at ${commit} does not list ${required}`);
  }
  const source: NetworkSource = { kind: "network", ref: commit, branch, commit, manifest };
  const reuse = previous?.manifest.season === manifest.season && previous.manifest.seasonLabel === manifest.seasonLabel ? previous : null;
  const work = Object.keys(manifest.files).flatMap((relative) => {
    const check = artifactCheck(relative, manifest);
    return check ? [{ relative, check }] : [];
  });
  const files = new Map<string, string>();
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < work.length) {
      const { relative, check } = work[next++];
      const kept = reuse && reuse.manifest.files[relative] === manifest.files[relative] ? reuse.snapshot.get(relative) : undefined;
      if (kept !== undefined) {
        files.set(relative, kept);
        continue;
      }
      try {
        files.set(relative, await withRetry(() => fetchPublished(source, relative, (text) => (check(text), text))));
      } catch (error) {
        failed = true;
        throw new Error(`${relative} at ${commit}: ${describe(error)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(SNAPSHOT_CONCURRENCY, work.length) }, worker));
  return { ...source, commit, manifest, snapshot: files };
}

// One server instance keeps the last complete snapshot (the fallback, and the base the next
// one reuses files from), the one being assembled, and the last failure.
let lastGood: (Snapshot & { order: number }) | null = null;
let assembling: { commit: string; promise: Promise<Snapshot> } | null = null;
let lastFailure: { commit: string; at: number; problem: string } | null = null;
let assembled = 0;

function snapshotAt(branch: string, commit: string): Promise<Snapshot> {
  if (lastGood?.commit === commit) return Promise.resolve(lastGood);
  if (lastFailure?.commit === commit && Date.now() - lastFailure.at < SNAPSHOT_RETRY_MS) {
    return Promise.reject(new Error(lastFailure.problem));
  }
  if (assembling?.commit !== commit) {
    const order = ++assembled;
    const promise = assembleSnapshot(branch, commit, lastGood);
    assembling = { commit, promise };
    promise
      .then(
        (snapshot) => {
          // A slower, older commit finishing late must not replace a newer one.
          if (!lastGood || lastGood.order < order) lastGood = { ...snapshot, order };
          if (lastFailure?.commit === commit) lastFailure = null;
        },
        (error) => {
          lastFailure = { commit, at: Date.now(), problem: describe(error) };
        },
      )
      .finally(() => {
        if (assembling?.promise === promise) assembling = null;
      });
  }
  return assembling.promise;
}

/** Where this render reads from: one complete snapshot, resolved once per render. */
const renderSource = cache(async (): Promise<Source> => {
  if (BUNDLED_ONLY) return { kind: "bundled", head: null, problem: null };
  let headCommit: string | null = null;
  try {
    const { branch, commit } = await currentHead();
    headCommit = commit;
    if (!commit) throw new Error(`the head commit of ${DATA_BRANCH} is unknown`);
    return { ...(await snapshotAt(branch, commit)), head: commit, problem: null };
  } catch (error) {
    const problem = describe(error);
    const fallback = lastGood ? `the last complete snapshot, ${lastGood.commit}` : "the bundled copy";
    console.error(`[live-data] no complete snapshot at the head; using ${fallback}:`, problem);
    return lastGood ? { ...lastGood, head: headCommit, problem } : { kind: "bundled", head: headCommit, problem };
  }
});

type Loaded<T> = { value: T; via: DataVia };

/**
 * A network read from a snapshot cannot fail for a file the manifest lists: it was read and
 * validated before the render started. The fallback is for the bundled source only.
 */
async function withFallback<T>(what: string, network: (() => Promise<T>) | null, fallback: () => T): Promise<Loaded<T>> {
  if (network) {
    try {
      return { value: await network(), via: "network" };
    } catch (error) {
      console.error(`[live-data] ${what} unavailable, using the bundled copy:`, describe(error));
    }
  }
  return { value: fallback(), via: "bundled" };
}

const network = (source: Source) => (source.kind === "network" ? source : null);

/** See "Delivery" at the top. A state that fell back to the bundled copy is stored too. */
function deliveryOf(source: Source, state: DataVia): Delivery {
  if (source.kind === "bundled" || state === "bundled") return "stored";
  return source.commit !== null && source.head === source.commit ? "current" : "older";
}

const loadState = cache(async (): Promise<Loaded<LiveState>> => {
  const source = network(await renderSource());
  return withFallback("state.json", source && (() => fetchPublished(source, "state.json", parseState)), () => bundledState);
});

const loadGames = cache(async (): Promise<Loaded<SeasonGame[]> & { key: string | null }> => {
  const source = network(await renderSource());
  const { value: state } = await loadState();
  const relative = `games/${state.season}.json`;
  const loaded = await withFallback(
    relative,
    source && (() => fetchPublished(source, relative, (text) => parseGames(text, state.season))),
    () => bundledGames(state.season),
  );
  // What the games were read from: the manifest's content hash, or the bundled copy.
  const hash = loaded.via === "network" ? (source?.manifest?.files[relative] ?? null) : null;
  const key = loaded.via === "bundled" ? `bundled:${relative}` : hash ? `sha256:${hash}` : null;
  return { ...loaded, key };
});

/** The whole ledger, only while main has no site manifest yet: at the render's commit, else bundled. */
const loadLedger = cache(async (): Promise<LedgerRow[]> => {
  const source = network(await renderSource());
  const { value: state } = await loadState();
  const relative = `ledger/${state.seasonLabel}.jsonl`;
  return (await withFallback(relative, source && (() => fetchPublished(source, relative, parseLedger)), () => bundledLedger(state.seasonLabel))).value;
});

// ---------------------------------------------------------------------------------------
// What pages use. Every function is memoized per render and never throws.

/** The published state (schema 2) for this render. */
export const getLiveState = cache(async (): Promise<LiveState> => (await loadState()).value);

/**
 * Whether this render's state came from the data branch or the copy bundled with the
 * deployment. The bundled copy can be days old, so pages label it.
 */
export const getLiveStateSource = cache(async (): Promise<DataVia> => (await loadState()).via);

/**
 * Which copy this render shows ("Delivery" at the top), with the commit it read (null for
 * the bundled copy), the data branch's head when resolved, and why they differ. The
 * masthead chip and FreshnessGuard carry `delivery`, so a reader of the served page (the
 * watchdog) can tell a stored copy from a current one.
 */
export const getDelivery = cache(
  async (): Promise<{ delivery: Delivery; commit: string | null; head: string | null; problem: string | null }> => {
    const source = await renderSource();
    const { via } = await loadState();
    return {
      delivery: deliveryOf(source, via),
      commit: source.kind === "network" ? source.commit : null,
      head: source.head ?? null,
      problem: source.problem ?? null,
    };
  },
);

/** Every game of the live season, in tip order. Empty if no copy can be read. */
export const getSeasonGames = cache(async (): Promise<SeasonGame[]> => (await loadGames()).value);

/**
 * A key for the content of this render's games: the manifest's SHA-256 of the games file,
 * or the bundled copy's name; null when neither is known. Equal keys mean equal games, so
 * work derived from the games alone can be cached under it across renders.
 */
export const getSeasonGamesKey = cache(async (): Promise<string | null> => (await loadGames()).key);

/** Every seal row for games on one ET date, all versions and kinds, in ledger order. */
export const getDaySeals = cache(async (etDate: string): Promise<SealRow[]> => {
  const source = network(await renderSource());
  const { value: state } = await loadState();
  const label = state.seasonLabel;
  if (source?.manifest) {
    const relative = siteDayPath(label, etDate);
    // The manifest lists every day with a seal; a date it does not list has none yet.
    if (!(relative in source.manifest.files)) return [];
    return (
      await withFallback(
        relative,
        () => fetchPublished(source, relative, (text) => parseDay(text, etDate)),
        () => bundledSiteFiles(label).days.get(etDate)?.seals ?? [],
      )
    ).value;
  }
  return deriveSiteFiles(await loadLedger()).days.get(etDate)?.seals ?? [];
});

/**
 * The season's ledger rows for the record and team pages: every row, grouped by its
 * game's month, with seals' `drivers` lists omitted. Use `getDaySeals` for drivers.
 */
export const getSeasonLedger = cache(async (): Promise<LedgerRow[]> => {
  const source = network(await renderSource());
  const { value: state } = await loadState();
  const label = state.seasonLabel;
  const manifest = source?.manifest;
  if (source && manifest && manifest.seasonLabel === label) {
    const months = await Promise.all(
      manifestMonthPaths(manifest).map(async (relative) => {
        const month = relative.slice(relative.lastIndexOf("/") + 1, -".json".length);
        return (
          await withFallback(
            relative,
            () => fetchPublished(source, relative, parseMonth),
            () => bundledSiteFiles(label).months.get(month)?.rows ?? [],
          )
        ).value;
      }),
    );
    return months.flat();
  }
  return [...deriveSiteFiles(await loadLedger()).months.values()].flatMap((file) => file.rows);
});

export async function getGameById(gameId: string): Promise<SeasonGame | null> {
  return (await getSeasonGames()).find((game) => game.id === gameId) ?? null;
}

/** Games per ET date, for the date strip; canceled games do not count. */
export const getGameCountsByDate = cache(async (): Promise<Record<string, number>> => {
  const counts: Record<string, number> = {};
  for (const game of await getSeasonGames()) {
    if (game.status === "canceled") continue;
    counts[game.etDate] = (counts[game.etDate] ?? 0) + 1;
  }
  return counts;
});

/**
 * The NBA reports the job stored for one ET date, or null. Pages need them only for
 * seals written before `driversComplete` (early November 2026), which kept three drivers
 * a side; those days are finished, so the copy bundled with the deployment is complete
 * and is the only one read (see `next.config.ts`).
 */
export async function getReportDay(etDate: string): Promise<LiveReportDay | null> {
  const { value: state } = await loadState();
  return bundled(`reports/${etDate}`, () => {
    const text = bundledFile(`reports/${state.seasonLabel}/${etDate}.json`);
    return text ? (JSON.parse(text) as LiveReportDay) : null;
  }, null);
}

/**
 * One model view (projections, team injury lists, player files, odds history) from the render's
 * snapshot: null when the manifest does not list it (the job did not publish it). From the
 * bundled source, the bundled copy, which main's frozen data/live does not have, so null.
 * Never throws.
 */
async function loadView<T>(relative: string, parse: (text: string) => T): Promise<T | null> {
  const source = network(await renderSource());
  const fallback = () =>
    bundled(relative, () => {
      const text = bundledFile(relative);
      return text ? parse(text) : null;
    }, null);
  if (source?.manifest && !(relative in source.manifest.files)) return null;
  if (!source) return fallback();
  return (await withFallback<T | null>(relative, () => fetchPublished(source, relative, parse), fallback)).value;
}

/**
 * Projections with the injury term for every scheduled game from the published slate's
 * date through six days later (`ProjectionsFile`, src/lib/season/projections.ts). Each
 * carries its basis: the seal rules on a stored report (`report`, with `reportAt`) or the
 * season simulation's charge from current absences (`current-absences`). Never a seal,
 * never scored: label every one as a projection. Null when not published.
 */
export const getProjections = cache(async (): Promise<ProjectionsFile | null> => {
  const { value: state } = await loadState();
  return loadView(siteProjectionsPath(state.seasonLabel), (text) => parseProjections(text, state.seasonLabel));
});

/**
 * Every team's injury list for its next scheduled game (`TeamInjuriesFile`): rows from
 * the report covering it with status, reason and report time, its filing state, and
 * players counted from box scores, each with the model's points. Null when not published.
 */
export const getTeamInjuryLists = cache(async (): Promise<TeamInjuriesFile | null> => {
  const { value: state } = await loadState();
  return loadView(siteTeamInjuriesPath(state.seasonLabel), (text) => parseTeamInjuries(text, state.seasonLabel));
});

/** Every player of the live season with averages, shooting, 548 impact and the 548 score (`PlayerIndexFile`). Null when not published. */
export const getPlayerIndex = cache(async (): Promise<PlayerIndexFile | null> => {
  const { value: state } = await loadState();
  return loadView(sitePlayerIndexPath(state.seasonLabel), (text) => parsePlayerIndex(text, state.seasonLabel));
});

/**
 * One team's players with their game logs (lines and did-not-play rows) and injury-report
 * listings (`TeamPlayersFile`). A traded player appears in each team's file for his games
 * there. Null when not published or for an unknown team.
 */
export const getTeamPlayers = cache(async (teamId: string): Promise<TeamPlayersFile | null> => {
  if (!/^\d+$/.test(teamId)) return null;
  const { value: state } = await loadState();
  return loadView(siteTeamPlayersPath(state.seasonLabel, teamId), (text) => parseTeamPlayers(text, state.seasonLabel, teamId));
});

/**
 * Every team's season odds by ET date (`OddsHistoryFile`, src/lib/season/odds-history.ts):
 * playoff, top-six, play-in and title odds, projected wins and rating per date, ending
 * with the published slate's date. Derived display data, never a model input, never
 * scored. Read from the render's snapshot like the other views, so it is from the same
 * commit as everything else the render shows. Null when not published (main's bundled
 * copy has none).
 */
export const getOddsHistory = cache(async (): Promise<OddsHistoryFile | null> => {
  const { value: state } = await loadState();
  return loadView(siteOddsHistoryPath(state.seasonLabel), (text) => parseOddsHistoryView(text, state.seasonLabel));
});

// ---------------------------------------------------------------------------------------
// The shadow model v4 (docs/live/registration-v4.md, W2): sealing beside the published
// model, never the published forecast.

/** v4's shadow file under data/live (the job's `SHADOW_FILE`, scripts/live/v4/live-v4.ts). */
export const siteShadowV4Path = (seasonLabel: string) => `site/${seasonLabel}/shadow-v4.json`;

type ScoreLine = { brier: number | null; logLoss: number | null };

/** What the site shows of v4's shadow file: its record and the same-games lines. */
export type ShadowV4View = {
  modelVersion: string;
  /** First ET date with v4 seals. */
  firstEtDate: string;
  slate: string;
  record: { sealed: number; scored: number; pending: number; missed: number; brier: number | null; logLoss: number | null };
  /** Games scored for v4, v2 and v1 alike, each on its own scored seal; nulls when `games` is 0. */
  sameGames: { games: number; v4: ScoreLine; v2: ScoreLine; v1: ScoreLine };
  /** v4's points per listed player (athleteId → points), for a later view. */
  impact: Record<string, number>;
};

const isCount = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0;
const isOptionalMetric = (value: unknown): value is number | null =>
  value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0);
const isEtDate = (value: unknown): value is string => isString(value) && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isScoreLine = (value: unknown): value is ScoreLine =>
  isRecord(value) && isOptionalMetric(value.brier) && isOptionalMetric(value.logLoss);

/** Validates the shadow file and keeps only what the site shows. Throws when malformed. */
export function parseShadowV4(text: string): ShadowV4View {
  const raw: unknown = JSON.parse(text);
  const record = isRecord(raw) ? raw.record : null;
  const same = isRecord(raw) ? raw.sameGames : null;
  const impact = isRecord(raw) ? raw.impact : null;
  if (
    !isRecord(raw) ||
    raw.version !== 1 ||
    raw.modelVersion !== V4_MODEL_VERSION ||
    !isEtDate(raw.firstEtDate) ||
    !isEtDate(raw.slate) ||
    !isRecord(record) ||
    !["sealed", "scored", "pending", "missed"].every((key) => isCount(record[key])) ||
    !isOptionalMetric(record.brier) ||
    !isOptionalMetric(record.logLoss) ||
    !isRecord(same) ||
    !isCount(same.games) ||
    !isScoreLine(same.v4) ||
    !isScoreLine(same.v2) ||
    !isScoreLine(same.v1) ||
    (impact !== undefined && !(isRecord(impact) && Object.values(impact).every((value) => typeof value === "number" && Number.isFinite(value))))
  ) {
    throw new Error("shadow-v4.json is malformed");
  }
  const line = (value: ScoreLine): ScoreLine => ({ brier: value.brier, logLoss: value.logLoss });
  return {
    modelVersion: raw.modelVersion,
    firstEtDate: raw.firstEtDate,
    slate: raw.slate,
    record: {
      sealed: record.sealed as number,
      scored: record.scored as number,
      pending: record.pending as number,
      missed: record.missed as number,
      brier: record.brier,
      logLoss: record.logLoss,
    },
    sameGames: { games: same.games, v4: line(same.v4), v2: line(same.v2), v1: line(same.v1) },
    impact: (impact ?? {}) as Record<string, number>,
  };
}

/**
 * v4's shadow file at the render's commit, or null when the manifest does not list it, it
 * cannot be read, or it does not validate. It is read outside the render's snapshot on
 * purpose: a shadow file never costs the published pages their snapshot, so it can never
 * make a render fall back to an older or stored copy. Never throws.
 */
export const getShadowV4 = cache(async (): Promise<ShadowV4View | null> => {
  try {
    const source = await renderSource();
    const { value: state } = await loadState();
    const relative = siteShadowV4Path(state.seasonLabel);
    if (source.kind !== "network") {
      return bundled(relative, () => {
        const text = bundledFile(relative);
        return text ? parseShadowV4(text) : null;
      }, null);
    }
    if (!source.manifest || !(relative in source.manifest.files)) return null;
    // Not from the snapshot, which does not hold it: downloaded at the same commit, against
    // the manifest's hash.
    const direct: NetworkSource = { kind: "network", ref: source.ref, branch: source.branch, commit: source.commit, manifest: source.manifest };
    return await fetchPublished(direct, relative, parseShadowV4);
  } catch (error) {
    console.error("[live-data] shadow-v4.json unavailable:", describe(error));
    return null;
  }
});

// ---------------------------------------------------------------------------------------
// The second shadow model v5 (docs/live/registration-v5.md, "Wiring as built"): v4 plus an
// on-court observation, sealing beside the published model, never the published forecast.

/** v5's shadow file under data/live (the job's `SHADOW_V5_FILE`, scripts/live/v5-shadow/live-v5.ts). */
export const siteShadowV5Path = (seasonLabel: string) => `site/${seasonLabel}/shadow-v5.json`;

/** What the site shows of v5's shadow file: its record and the same-games lines. */
export type ShadowV5View = {
  modelVersion: string;
  /** First ET date with v5 seals. */
  firstEtDate: string;
  /** The stop switch's last ET date, or null while v5 keeps sealing. */
  lastEtDate: string | null;
  slate: string;
  record: { sealed: number; scored: number; pending: number; missed: number; brier: number | null; logLoss: number | null };
  /** Games scored for v5, v4, v2 and v1 alike, each on its own scored seal; nulls when `games` is 0. */
  sameGames: { games: number; v5: ScoreLine; v4: ScoreLine; v2: ScoreLine; v1: ScoreLine };
};

/** Validates v5's shadow file and keeps only what the site shows. Throws when malformed. */
export function parseShadowV5(text: string): ShadowV5View {
  const raw: unknown = JSON.parse(text);
  const record = isRecord(raw) ? raw.record : null;
  const same = isRecord(raw) ? raw.sameGames : null;
  if (
    !isRecord(raw) ||
    raw.version !== 1 ||
    raw.modelVersion !== V5_MODEL_VERSION ||
    !isEtDate(raw.firstEtDate) ||
    !(raw.lastEtDate === null || isEtDate(raw.lastEtDate)) ||
    !isEtDate(raw.slate) ||
    !isRecord(record) ||
    !["sealed", "scored", "pending", "missed"].every((key) => isCount(record[key])) ||
    !isOptionalMetric(record.brier) ||
    !isOptionalMetric(record.logLoss) ||
    !isRecord(same) ||
    !isCount(same.games) ||
    !isScoreLine(same.v5) ||
    !isScoreLine(same.v4) ||
    !isScoreLine(same.v2) ||
    !isScoreLine(same.v1)
  ) {
    throw new Error("shadow-v5.json is malformed");
  }
  const line = (value: ScoreLine): ScoreLine => ({ brier: value.brier, logLoss: value.logLoss });
  return {
    modelVersion: raw.modelVersion,
    firstEtDate: raw.firstEtDate,
    lastEtDate: raw.lastEtDate,
    slate: raw.slate,
    record: {
      sealed: record.sealed as number,
      scored: record.scored as number,
      pending: record.pending as number,
      missed: record.missed as number,
      brier: record.brier,
      logLoss: record.logLoss,
    },
    sameGames: { games: same.games, v5: line(same.v5), v4: line(same.v4), v2: line(same.v2), v1: line(same.v1) },
  };
}

/**
 * v5's shadow file at the render's commit, or null when the manifest does not list it, it
 * cannot be read, or it does not validate. Read outside the render's snapshot exactly as
 * `getShadowV4` is, so it never costs the published pages their snapshot. Never throws.
 */
export const getShadowV5 = cache(async (): Promise<ShadowV5View | null> => {
  try {
    const source = await renderSource();
    const { value: state } = await loadState();
    const relative = siteShadowV5Path(state.seasonLabel);
    if (source.kind !== "network") {
      return bundled(relative, () => {
        const text = bundledFile(relative);
        return text ? parseShadowV5(text) : null;
      }, null);
    }
    if (!source.manifest || !(relative in source.manifest.files)) return null;
    const direct: NetworkSource = { kind: "network", ref: source.ref, branch: source.branch, commit: source.commit, manifest: source.manifest };
    return await fetchPublished(direct, relative, parseShadowV5);
  } catch (error) {
    console.error("[live-data] shadow-v5.json unavailable:", describe(error));
    return null;
  }
});

// ---------------------------------------------------------------------------------------
// The shadow model v2m (docs/live/registration-v2m.md, "Wiring as built"): v2 with a new rule
// for expected minutes, sealing beside the published model, never the published forecast.

/** v2m's shadow file under data/live (the job's `SHADOW_V2M_FILE`, scripts/live/v2m-shadow/live-v2m.ts). */
export const siteShadowV2mPath = (seasonLabel: string) => `site/${seasonLabel}/shadow-v2m.json`;

/** What the site shows of v2m's shadow file: its own running record, nothing compared. */
export type ShadowV2mView = {
  modelVersion: string;
  /** First ET date with v2m seals. */
  firstEtDate: string;
  /** The stop switch's last ET date, or null while v2m keeps sealing. */
  stopEtDate: string | null;
  slate: string;
  record: { sealed: number; scored: number; pending: number; missed: number; brier: number | null; logLoss: number | null };
  /** Stage B's standing (registration-v2m.md, "Stage B"); null when the file carries none or it is malformed. */
  stageB: StageBView | null;
};

/** What the site shows of Stage B: progress, and the one reading once it is formed. */
export type StageBView = {
  registeredGames: number;
  counted: number;
  completeBy: "games" | "season-end" | null;
  reading: { games: number; estimate: number; lower: number; upper: number; word: string } | null;
};

const STAGE_B_WORDS: readonly string[] = ["worse than v2", "not worse than v2 over 500 games", "not settled"];

/**
 * Stage B's part of a shadow file (v2m's, or v2a's with its own words), or null when absent or
 * malformed (the rest of the file still shows).
 */
function parseStageB(raw: unknown, words: readonly string[] = STAGE_B_WORDS): StageBView | null {
  if (!isRecord(raw) || !isCount(raw.registeredGames) || !isCount(raw.counted)) return null;
  const completeBy = raw.completeBy === "games" || raw.completeBy === "season-end" ? raw.completeBy : null;
  if (raw.completeBy !== null && completeBy === null) return null;
  let reading: StageBView["reading"] = null;
  if (raw.reading !== null) {
    const r = raw.reading;
    const d = isRecord(r) ? r.d : null;
    if (
      !isRecord(r) ||
      !isCount(r.games) ||
      !isRecord(d) ||
      ![d.estimate, d.lower, d.upper].every((value) => typeof value === "number" && Number.isFinite(value)) ||
      typeof r.word !== "string" ||
      !words.includes(r.word)
    ) {
      return null;
    }
    reading = { games: r.games, estimate: d.estimate as number, lower: d.lower as number, upper: d.upper as number, word: r.word };
  }
  if ((reading === null) !== (completeBy === null)) return null;
  return { registeredGames: raw.registeredGames, counted: raw.counted, completeBy, reading };
}

/** Validates v2m's shadow file and keeps only what the site shows. Throws when malformed. */
export function parseShadowV2m(text: string): ShadowV2mView {
  const raw: unknown = JSON.parse(text);
  const record = isRecord(raw) ? raw.record : null;
  if (
    !isRecord(raw) ||
    raw.version !== 1 ||
    raw.modelVersion !== V2M_MODEL_VERSION ||
    !isEtDate(raw.firstEtDate) ||
    !(raw.stopEtDate === null || isEtDate(raw.stopEtDate)) ||
    !isEtDate(raw.slate) ||
    !isRecord(record) ||
    !["sealed", "scored", "pending", "missed"].every((key) => isCount(record[key])) ||
    !isOptionalMetric(record.brier) ||
    !isOptionalMetric(record.logLoss)
  ) {
    throw new Error("shadow-v2m.json is malformed");
  }
  return {
    modelVersion: raw.modelVersion,
    firstEtDate: raw.firstEtDate,
    stopEtDate: raw.stopEtDate,
    slate: raw.slate,
    record: {
      sealed: record.sealed as number,
      scored: record.scored as number,
      pending: record.pending as number,
      missed: record.missed as number,
      brier: record.brier,
      logLoss: record.logLoss,
    },
    stageB: parseStageB(raw.stageB),
  };
}

/**
 * v2m's shadow file at the render's commit, or null when the manifest does not list it, it
 * cannot be read, or it does not validate. Read outside the render's snapshot exactly as
 * `getShadowV4` is, so it never costs the published pages their snapshot. Never throws.
 */
export const getShadowV2m = cache(async (): Promise<ShadowV2mView | null> => {
  try {
    const source = await renderSource();
    const { value: state } = await loadState();
    const relative = siteShadowV2mPath(state.seasonLabel);
    if (source.kind !== "network") {
      return bundled(relative, () => {
        const text = bundledFile(relative);
        return text ? parseShadowV2m(text) : null;
      }, null);
    }
    if (!source.manifest || !(relative in source.manifest.files)) return null;
    const direct: NetworkSource = { kind: "network", ref: source.ref, branch: source.branch, commit: source.commit, manifest: source.manifest };
    return await fetchPublished(direct, relative, parseShadowV2m);
  } catch (error) {
    console.error("[live-data] shadow-v2m.json unavailable:", describe(error));
    return null;
  }
});

// ---------------------------------------------------------------------------------------
// The shadow model v2a (docs/live/registration-v2a.md, "Wiring as built"): v2m with status
// weights banded by expected minutes, sealing beside the published model, never the published
// forecast. Read exactly as v2m's file is.

/** v2a's shadow file under data/live (the job's `SHADOW_V2A_FILE`, scripts/live/v2a-shadow/live-v2a.ts). */
export const siteShadowV2aPath = (seasonLabel: string) => `site/${seasonLabel}/shadow-v2a.json`;

/** One player's v2a charge on one v2a seal, kept because it differs from v2's or v2m's (the job's `V2aCharge`). */
export type V2aChargeView = { athleteId: string; name: string; side: "home" | "away"; status: string | null; points: number };
/** A v2a seal's differing charges, keyed to the run and kind of the seal it sits beside. */
export type V2aChargeSealView = { sealKind: string; runId: string; players: V2aChargeView[] };

/** What the site shows of v2a's shadow file: its own running record, Stage B, and the game page's charges. */
export type ShadowV2aView = ShadowV2mView & {
  /** Per game ID: v2a's charges where they differ from v2's or v2m's seal of the same run. */
  inTesting: Record<string, V2aChargeSealView[]>;
};

/**
 * v2a's version and Stage B words, by literal: only v2a's own files import v2a's modules
 * (tests/v2a-isolation.test.ts). tests/published-shadow-v2a.test.ts keeps both equal to the
 * registered constants.
 */
export const SHADOW_V2A_MODEL_VERSION = "live-2026.27-v2a";
export const V2A_STAGE_B_WORDS: readonly string[] = ["worse than v2m", "not worse than v2m over 500 games", "not settled"];

const isCharge = (value: unknown): value is V2aChargeView =>
  isRecord(value) &&
  isString(value.athleteId) &&
  isString(value.name) &&
  (value.side === "home" || value.side === "away") &&
  (value.status === null || isString(value.status)) &&
  typeof value.points === "number" &&
  Number.isFinite(value.points) &&
  value.points >= 0;

/** The game page's charges, or an empty map when absent or malformed (the rest of the file still shows). */
function parseV2aCharges(raw: unknown): Record<string, V2aChargeSealView[]> {
  if (!isRecord(raw)) return {};
  const out: Record<string, V2aChargeSealView[]> = {};
  for (const [gameId, seals] of Object.entries(raw)) {
    if (
      !Array.isArray(seals) ||
      !seals.every((seal) => isRecord(seal) && isString(seal.sealKind) && isString(seal.runId) && Array.isArray(seal.players) && seal.players.every(isCharge))
    ) {
      return {};
    }
    out[gameId] = (seals as UnknownRecord[]).map((seal) => ({
      sealKind: seal.sealKind as string,
      runId: seal.runId as string,
      players: (seal.players as V2aChargeView[]).map((player) => ({ ...player })),
    }));
  }
  return out;
}

/** Validates v2a's shadow file and keeps only what the site shows. Throws when malformed. */
export function parseShadowV2a(text: string): ShadowV2aView {
  const raw: unknown = JSON.parse(text);
  const record = isRecord(raw) ? raw.record : null;
  if (
    !isRecord(raw) ||
    raw.version !== 1 ||
    raw.modelVersion !== SHADOW_V2A_MODEL_VERSION ||
    !isEtDate(raw.firstEtDate) ||
    !(raw.stopEtDate === null || isEtDate(raw.stopEtDate)) ||
    !isEtDate(raw.slate) ||
    !isRecord(record) ||
    !["sealed", "scored", "pending", "missed"].every((key) => isCount(record[key])) ||
    !isOptionalMetric(record.brier) ||
    !isOptionalMetric(record.logLoss)
  ) {
    throw new Error("shadow-v2a.json is malformed");
  }
  return {
    modelVersion: raw.modelVersion,
    firstEtDate: raw.firstEtDate,
    stopEtDate: raw.stopEtDate,
    slate: raw.slate,
    record: {
      sealed: record.sealed as number,
      scored: record.scored as number,
      pending: record.pending as number,
      missed: record.missed as number,
      brier: record.brier,
      logLoss: record.logLoss,
    },
    stageB: parseStageB(raw.stageB, V2A_STAGE_B_WORDS),
    inTesting: parseV2aCharges(raw.inTesting),
  };
}

/**
 * v2a's shadow file at the render's commit, or null when the manifest does not list it, it
 * cannot be read, or it does not validate. Read exactly as `getShadowV2m`. Never throws.
 */
export const getShadowV2a = cache(async (): Promise<ShadowV2aView | null> => {
  try {
    const source = await renderSource();
    const { value: state } = await loadState();
    const relative = siteShadowV2aPath(state.seasonLabel);
    if (source.kind !== "network") {
      return bundled(relative, () => {
        const text = bundledFile(relative);
        return text ? parseShadowV2a(text) : null;
      }, null);
    }
    if (!source.manifest || !(relative in source.manifest.files)) return null;
    const direct: NetworkSource = { kind: "network", ref: source.ref, branch: source.branch, commit: source.commit, manifest: source.manifest };
    return await fetchPublished(direct, relative, parseShadowV2a);
  } catch (error) {
    console.error("[live-data] shadow-v2a.json unavailable:", describe(error));
    return null;
  }
});

// ---------------------------------------------------------------------------------------
// How finished games' scores moved (src/lib/season/game-flow-store.ts), for the charts.

function parseFlowDay(text: string, etDate: string): FlowDay {
  const raw: unknown = JSON.parse(text);
  const problems = flowDayProblems(raw, etDate);
  if (problems.length > 0) throw new Error(problems.slice(0, 3).join("; "));
  return raw as FlowDay;
}

/**
 * Every finished game of one ET date whose changes of score the job has stored, by game ID;
 * null when the date has no file yet, it cannot be read, or it does not validate. Read at the
 * render's commit but outside its snapshot, as the shadow files are: one date is downloaded when
 * a page asks for it, never a season of dates by every server instance, and a bad file costs a
 * page its lines, never its snapshot. Kept under its content hash like every other file. Pages
 * take their charts from `loadFlows` (flow-loader.ts), not from here. Never throws.
 */
export const getGameFlows = cache(async (etDate: string): Promise<Record<string, StoredFlowGame> | null> => {
  if (!isEtDate(etDate)) return null;
  try {
    const source = await renderSource();
    const { value: state } = await loadState();
    const relative = flowDayPath(state.seasonLabel, etDate);
    if (source.kind !== "network") {
      return bundled<FlowDay | null>(relative, () => {
        const text = bundledFile(relative);
        return text ? parseFlowDay(text, etDate) : null;
      }, null)?.games ?? null;
    }
    if (!source.manifest || !(relative in source.manifest.files)) return null;
    const direct: NetworkSource = { kind: "network", ref: source.ref, branch: source.branch, commit: source.commit, manifest: source.manifest };
    return (await fetchPublished(direct, relative, (text) => parseFlowDay(text, etDate), OPTIONAL_FILE_TIMEOUT_MS)).games;
  } catch (error) {
    console.error(`[live-data] flows of ${etDate} unavailable:`, describe(error));
    return null;
  }
});

/**
 * The state, games and data provenance for /api/live/health, from one source. Route
 * handlers are not React renders, so `cache` does not memoize there; selecting the source
 * once keeps a response from mixing two selections.
 */
export async function getLiveHealthSnapshot(): Promise<{
  liveState: LiveState;
  games: SeasonGame[];
  /** As `getDelivery` says for a page rendered from the same source. */
  delivery: Delivery;
  data: {
    source: DataVia;
    branch: string | null;
    /** The data commit this response read, or null for the bundled copy. */
    commit: string | null;
    /** The data branch's head when this response resolved it, or null if unknown. */
    head: string | null;
    manifest: boolean;
    state: DataVia;
    games: DataVia;
    /** Why this response does not show the head, or null when it does. */
    problem: string | null;
  };
}> {
  const source = await renderSource();
  const liveState = source.kind === "network" ? await fetchPublished(source, "state.json", parseState) : bundledState;
  const games =
    source.kind === "network"
      ? await fetchPublished(source, `games/${liveState.season}.json`, (text) => parseGames(text, liveState.season))
      : bundledGames(liveState.season);
  return {
    liveState,
    games,
    delivery: deliveryOf(source, source.kind),
    data: {
      source: source.kind,
      branch: source.kind === "network" ? source.branch : null,
      commit: source.kind === "network" ? source.commit : null,
      head: source.head ?? null,
      manifest: source.kind === "network" && source.manifest !== null,
      state: source.kind,
      games: source.kind,
      problem: source.problem ?? null,
    },
  };
}

/** Where this response's state and games came from. */
export async function getLiveDataStatus() {
  return (await getLiveHealthSnapshot()).data;
}
