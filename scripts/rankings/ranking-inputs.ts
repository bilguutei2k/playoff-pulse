// Reads everything the ranking needs from data/rankings/2026-12/: the in-house dataset, the
// criteria, the outside inputs (keyed by ESPN athlete ID) and the optional panel.json and
// status.json, and assembles the engine's ExternalInputs. Shared by build-ranking.ts and
// report-amendments.ts.

import * as fs from "node:fs";
import * as path from "node:path";
import { readCriteria, type Criteria } from "../../src/lib/rankings/criteria";
import type { AwardsSeason, ExternalInputs, InhouseDataset, MetricEntry, PanelGrades, Phase, StatusFile } from "../../src/lib/rankings/types";

export const MONTH = "2026-12";
export const folder = path.join(process.cwd(), "data", "rankings", MONTH);
export const criteriaFile = path.join(folder, "criteria.json");
const outside = path.join(folder, "outside");
export const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf-8")) as T;

export type BbrefLine = { team: string; G: number; MP: number; bpm: number | null; fg3_pct?: number | null } & Record<string, unknown>;
export type Bio = { dateOfBirth: string | null; heightIn: number | null; displayHeight: string | null; weightLb: number | null; position: string | null; team: string | null; headshot: string | null; injury: unknown };
export type MetricsRow = { epm?: number; darko?: number; xrapm?: number; rapmTimeDecay?: number; rapm3y?: number; lebron?: Array<[number, number, number]>; epmBySeason?: Record<string, number> };
export type AwardsRow = AwardsSeason & { dpoy: number; allDefense: number };

export type RankingInputs = {
  dataset: InhouseDataset;
  criteria: Criteria;
  /** With panel and status when their files exist. */
  external: ExternalInputs;
  /** The same without panel.json and status.json (for freezing c). */
  externalBare: ExternalInputs;
  status: StatusFile | null;
  bbref: Record<string, Record<string, Partial<Record<Phase, BbrefLine>>>>;
  bios: Record<string, Bio>;
  metrics: Record<string, MetricsRow>;
  awards: Record<string, Record<string, AwardsRow>>;
  media: { lists: Array<{ id: string }>; players: Record<string, Record<string, number>> };
};

const RUNNING = ["epm", "darko", "xrapm", "rapmTimeDecay", "rapm3y"] as const;

export function loadRankingInputs(): RankingInputs {
  const dataset = readJson<InhouseDataset>(path.join(folder, "inhouse.json"));
  const criteria = readCriteria(readJson(criteriaFile));
  const bbref = readJson<{ players: RankingInputs["bbref"] }>(path.join(outside, "bbref.json")).players;
  const bios = readJson<{ players: Record<string, Bio> }>(path.join(outside, "bios.json")).players;
  const metrics = readJson<{ players: Record<string, MetricsRow> }>(path.join(outside, "metrics.json")).players;
  const awards = readJson<{ players: Record<string, Record<string, AwardsRow>> }>(path.join(outside, "awards.json")).players;
  const media = readJson<RankingInputs["media"]>(path.join(outside, "media.json"));
  const panelFile = path.join(folder, "panel.json");
  const statusFile = path.join(folder, "status.json");
  const panel = fs.existsSync(panelFile) ? readJson<Record<string, PanelGrades>>(panelFile) : undefined;
  const status = fs.existsSync(statusFile) ? readStatus(readJson<unknown>(statusFile)) : null;

  const running: Record<string, Record<string, number>> = Object.fromEntries(RUNNING.map((id) => [id, {}]));
  const seasonal: Record<string, Record<string, MetricEntry[]>> = { bpm: {}, lebron: {} };
  for (const [athleteId, row] of Object.entries(metrics)) {
    for (const id of RUNNING) {
      const value = row[id];
      if (typeof value === "number") running[id][athleteId] = value;
    }
    if (row.lebron?.length) seasonal.lebron[athleteId] = row.lebron.map(([season, value, minutes]) => ({ season, phase: "regular", value, minutes }));
  }
  for (const [athleteId, seasons] of Object.entries(bbref)) {
    const entries: MetricEntry[] = [];
    for (const [season, phases] of Object.entries(seasons)) {
      for (const phase of ["regular", "playoff"] as const) {
        const line = phases[phase];
        if (line && typeof line.bpm === "number" && line.MP > 0) entries.push({ season: Number(season), phase, value: line.bpm, minutes: line.MP });
      }
    }
    if (entries.length) seasonal.bpm[athleteId] = entries;
  }
  const birthDates: Record<string, string> = {};
  for (const [athleteId, bio] of Object.entries(bios)) if (bio.dateOfBirth) birthDates[athleteId] = bio.dateOfBirth;
  const awardInputs: NonNullable<ExternalInputs["awards"]> = {};
  for (const [athleteId, seasons] of Object.entries(awards)) {
    awardInputs[athleteId] = Object.fromEntries(Object.entries(seasons).map(([season, row]) => [season, { allNba: row.allNba, mvp: row.mvp, anyVotes: row.anyVotes, games: row.games }]));
  }
  const mediaLists: Record<string, Record<string, number>> = Object.fromEntries(media.lists.map((list) => [list.id, {}]));
  for (const [athleteId, ranks] of Object.entries(media.players)) for (const [list, rank] of Object.entries(ranks)) mediaLists[list][athleteId] = rank;

  const externalBare: ExternalInputs = { running, seasonal, birthDates, awards: awardInputs, mediaLists };
  const external: ExternalInputs = {
    ...externalBare,
    ...(panel ? { panel } : {}),
    ...(status ? { outForSeason: status.outForSeason.map((row) => row.athleteId), outLong: status.outLong.map((row) => row.athleteId) } : {}),
  };
  return { dataset, criteria, external, externalBare, status, bbref, bios, metrics, awards, media };
}

/** Checks status.json's shape; throws with the first problem. */
export function readStatus(raw: unknown): StatusFile {
  const file = raw as StatusFile;
  if (!file || !Array.isArray(file.outForSeason) || !Array.isArray(file.outLong)) throw new Error("status.json needs outForSeason and outLong arrays");
  for (const row of [...file.outForSeason, ...file.outLong]) {
    if (typeof row.athleteId !== "string" || !row.athleteId) throw new Error(`status.json row without athleteId: ${JSON.stringify(row)}`);
  }
  return file;
}
