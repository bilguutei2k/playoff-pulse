// The 548 Top 20 page's data: page.json is exactly what scripts/rankings/page-data.ts produces
// from its inputs, every card's arithmetic adds up to the published score, the commentary
// covers the top 20, pool ranks are among pool players only, the "published" variant
// reproduces ranking.json, and the page reads page.json, never ranking.json.

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { PILLAR_KEYS, commentaryProblems, type PageData } from "@/lib/rankings/page-data";
import { SEASON_TEAMS } from "@/lib/season/teams";
import { teamDisplay } from "@/lib/view/teams";
import { FOLDER, HEADSHOT_DIR, buildPageData, pageJsonText } from "../scripts/rankings/page-data";
import { loadRankingInputs } from "../scripts/rankings/ranking-inputs";
import { buildVariants, type VariantsFile } from "../scripts/rankings/variants";

const root = process.cwd();
const read = <T>(file: string): T => JSON.parse(fs.readFileSync(path.join(root, file), "utf-8")) as T;
const pageText = fs.readFileSync(path.join(root, FOLDER, "page.json"), "utf-8");
const page = JSON.parse(pageText) as PageData;
type Ranked = { rank: number; athleteId: string; score: number; inPool: boolean };
const ranking = read<{ players: Ranked[] }>(path.join(FOLDER, "ranking.json"));
const cents = (value: number) => Math.round(value * 100);

describe("page.json", () => {
  it("is exactly what the script produces from its inputs", () => {
    expect(pageJsonText(buildPageData(root, page.commentarySource))).toBe(pageText);
  });

  it("is built from the lead's commentary file when it exists", () => {
    if (fs.existsSync(path.join(root, FOLDER, "commentary.json"))) expect(page.commentarySource).toBe(path.join(FOLDER, "commentary.json"));
  });

  it("stays under 400 KB", () => {
    expect(Buffer.byteLength(pageText)).toBeLessThan(400 * 1024);
  });

  it("shows the published top 20 in order and ranks 21 to 30 as just missed", () => {
    expect(page.cards.map((card) => [card.athleteId, card.rank, card.score])).toEqual(ranking.players.slice(0, 20).map((p) => [p.athleteId, p.rank, p.score]));
    expect(page.justMissed.map((row) => [row.athleteId, row.rank, row.score])).toEqual(ranking.players.slice(20, 30).map((p) => [p.athleteId, p.rank, p.score]));
  });

  it("every card's 50 + pillars equals its score to the hundredth", () => {
    for (const card of page.cards) {
      const { base, pillars, score } = card.arithmetic;
      const total = cents(base) + PILLAR_KEYS.reduce((sum, key) => sum + cents(pillars[key]), 0);
      expect(total, card.name).toBe(cents(score));
      expect(score).toBe(card.score);
    }
  });

  it("has a kicker, body and why for every one of the top 20", () => {
    for (const card of page.cards) {
      expect(card.commentary?.kicker, card.name).toBeTruthy();
      expect(card.commentary?.body, card.name).toBeTruthy();
      expect(card.commentary?.why, card.name).toBeTruthy();
    }
  });

  it("gives pool ranks among the 240 pool players only, and none to a player outside the pool", () => {
    const inPool = new Map(ranking.players.map((p) => [p.athleteId, p.inPool]));
    for (const card of page.cards) {
      expect(card.inPool).toBe(inPool.get(card.athleteId));
      for (const rank of [...Object.values(card.pillarRanks), ...Object.values(card.familyRanks)]) {
        if (card.inPool) {
          expect(rank).toBeGreaterThanOrEqual(1);
          expect(rank).toBeLessThanOrEqual(page.poolSize);
        } else {
          expect(rank).toBeNull();
        }
      }
    }
    for (const row of page.justMissed) expect(row.inPool).toBe(inPool.get(row.athleteId));
  });

  it("uses the site's standard team codes everywhere", () => {
    const rows = [...page.cards, ...page.justMissed, ...page.compare, ...page.omissions, ...page.status.players, ...page.variants.flatMap((variant) => variant.list)];
    for (const row of rows) expect(row.team, row.name).toBe(teamDisplay(row.teamId).code);
    const codes = new Set(SEASON_TEAMS.map((team) => teamDisplay(team.id).code));
    for (const card of page.cards) for (const series of card.series) expect(codes.has(series.team) && codes.has(series.opponent), `${series.team} ${series.opponent}`).toBe(true);
  });

  it("writes status dates out in words, never as ISO dates", () => {
    const shown = JSON.stringify([page.status.players, page.cards.map((card) => card.status)]);
    expect(shown).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });

  it("has a headshot under 60 KB for each player it shows with one", () => {
    for (const entry of [...page.cards, ...page.justMissed]) {
      if (!entry.headshot) continue;
      const file = path.join(root, HEADSHOT_DIR, `${entry.athleteId}.webp`);
      expect(fs.existsSync(file), entry.name).toBe(true);
      expect(fs.statSync(file).size, entry.name).toBeLessThan(60 * 1024);
    }
  });
});

describe("commentary check", () => {
  const top20 = ranking.players.slice(0, 20).map((p) => p.athleteId);
  const source = read<Record<string, unknown> & { players: Record<string, Record<string, string>> }>(page.commentarySource);

  it("accepts the file the page is built from", () => {
    expect(commentaryProblems(source, top20)).toEqual([]);
  });

  it.each(["kicker", "body", "why"])("fails when one of the top 20 lacks %s", (field) => {
    const copy = structuredClone(source);
    copy.players[top20[7]][field] = "";
    expect(commentaryProblems(copy, top20)).toEqual([`player ${top20[7]} lacks ${field}`]);
    delete copy.players[top20[3]];
    expect(commentaryProblems(copy, top20).length).toBe(4);
  });
});

describe("variants", () => {
  const variants = read<VariantsFile>(path.join(FOLDER, "variants.json"));

  it("the published variant reproduces ranking.json exactly", () => {
    const published = variants.variants.find((variant) => variant.id === "published");
    expect(published?.top30).toEqual(ranking.players.slice(0, 30).map((p) => ({ athleteId: p.athleteId, rank: p.rank, score: p.score })));
  });

  it("variants.json is what the engine gives now, for every variant", () => {
    const inputs = loadRankingInputs();
    expect(buildVariants({ dataset: inputs.dataset, criteria: inputs.criteria, external: inputs.external, edition: variants.edition })).toEqual(variants);
  });

  it("rescales every variant so its top player is 98, and no score on the page exceeds 100", () => {
    for (const variant of variants.variants) {
      expect(Math.abs(variant.top30[0].score - 98), variant.id).toBeLessThan(0.05);
      for (const row of variant.top30) expect(row.score, `${variant.id} ${row.athleteId}`).toBeLessThanOrEqual(100);
    }
    const shown = [...page.cards, ...page.justMissed, ...page.compare, ...page.omissions, ...page.variants.flatMap((variant) => variant.list)];
    for (const row of shown) if (row.score !== null) expect(row.score, row.name).toBeLessThanOrEqual(100);
  });

  it("lists only players who were out on the edition date in the status section, every one of them on the page", () => {
    const shown = new Set([...page.cards, ...page.justMissed, ...page.omissions].map((row) => row.athleteId));
    for (const row of page.status.players) expect(shown.has(row.athleteId), row.name).toBe(true);
    for (const card of page.cards) if (card.status?.kind === "out") expect(page.status.players.some((row) => row.athleteId === card.athleteId), card.name).toBe(true);
  });
});

describe("the page", () => {
  it("imports page.json and never ranking.json", () => {
    const files = fs.readdirSync(path.join(root, "src", "app", "top-20")).map((name) => fs.readFileSync(path.join(root, "src", "app", "top-20", name), "utf-8"));
    expect(files.some((text) => text.includes("rankings/2026-12/page.json"))).toBe(true);
    for (const text of files) expect(text).not.toMatch(/ranking\.json|inhouse\.json|variants\.json/);
  });
});
