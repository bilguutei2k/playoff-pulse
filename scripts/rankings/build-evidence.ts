// Evidence sheets for the trait panel: the top 40 by pre-panel score, in alphabetical order
// (by family name), with no all-in-one metric, no awards other than All-Defensive and DPOY
// voting, no media ranks and no draft score or rank. Writes data/rankings/2026-12/evidence.json
// and the markdown sheets (argv[2], default /Users/bilguutei/dev/548-top20/out/evidence-sheets.md).
//
// Pool percentiles ([p..]) are the percentile of the raw value among the 240 reference-pool
// players with a value for the same figure and season: a higher number means a larger value,
// not a better one (a high turnover % or foul rate also gets a high percentile).
//
// Run: corepack pnpm exec tsx scripts/rankings/build-evidence.ts [markdownFile]

import * as fs from "node:fs";
import * as path from "node:path";
import type { InhouseDataset, Phase } from "../../src/lib/rankings/types";

const root = process.cwd();
const folder = path.join(root, "data", "rankings", "2026-12");
const outside = path.join(folder, "outside");
const mdFile = process.argv[2] ?? "/Users/bilguutei/dev/548-top20/out/evidence-sheets.md";
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, "utf-8")) as T;

type Line = Record<string, number | string | null>;
type RankRow = { athleteId: string; name: string; team: string; inPool: boolean; scorePrePanel: number; bio: { ageToday: number | null; height: string | null; heightIn: number | null; weightLb: number | null; position: string | null } };
const dataset = readJson<InhouseDataset>(path.join(folder, "inhouse.json"));
const ranking = readJson<{ players: RankRow[] }>(path.join(folder, "ranking.json"));
const bbref = readJson<{ players: Record<string, Record<string, Partial<Record<Phase, Line>>>> }>(path.join(outside, "bbref.json")).players;
const tracking = readJson<{ players: Record<string, Record<string, Line>> }>(path.join(outside, "tracking.json")).players;
const awards = readJson<{ players: Record<string, Record<string, { dpoy: number; allDefense: number }>> }>(path.join(outside, "awards.json")).players;
const playerById = new Map(dataset.players.map((player) => [player.athleteId, player]));
const pool = ranking.players.filter((row) => row.inPool).map((row) => row.athleteId);

const SEASONS = ["2027", "2026"] as const;
const LABEL: Record<string, string> = { "2027": "2026-27", "2026": "2025-26", "2025": "2024-25", "2024": "2023-24" };

// ---------------------------------------------------------------------------
// Figures: id, label, source, unit, digits
// ---------------------------------------------------------------------------

type Figure = { id: string; label: string; get: (athleteId: string, season: string) => number | null; unit: "%" | "frac%" | "" | "in"; digits: number };
const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const ref = (key: string) => (athleteId: string, season: string) => num(bbref[athleteId]?.[season]?.regular?.[key]);
const track = (key: string) => (athleteId: string, season: string) => num(tracking[athleteId]?.[season]?.[key]);

const SCALABILITY: Figure[] = [
  { id: "usage", label: "Usage %", get: ref("usg_pct"), unit: "%", digits: 1 },
  { id: "assisted2", label: "Assisted share of 2P makes", get: ref("pct_ast_fg2"), unit: "frac%", digits: 0 },
  { id: "assisted3", label: "Assisted share of 3P makes", get: ref("pct_ast_fg3"), unit: "frac%", digits: 0 },
  { id: "cs3pa", label: "Catch-and-shoot 3PA per game", get: track("cs3pa"), unit: "", digits: 1 },
  { id: "cs3pct", label: "Catch-and-shoot 3P%", get: track("cs3pct"), unit: "%", digits: 1 },
  { id: "pu3pa", label: "Pull-up 3PA per game", get: track("pu3pa"), unit: "", digits: 1 },
  { id: "pu3pct", label: "Pull-up 3P%", get: track("pu3pct"), unit: "%", digits: 1 },
  { id: "fg3aRate", label: "3-point attempt rate (3PA/FGA)", get: ref("fg3a_per_fga_pct"), unit: "frac%", digits: 1 },
  { id: "fg3pct", label: "3P%", get: ref("fg3_pct"), unit: "frac%", digits: 1 },
  { id: "ftRate", label: "Free-throw rate (FTA/FGA)", get: ref("fta_per_fga_pct"), unit: "frac%", digits: 1 },
  { id: "onBall", label: "On-ball time %", get: track("onBallPct"), unit: "%", digits: 1 },
  { id: "potAst", label: "Potential assists per 100", get: track("potentialAssists100"), unit: "", digits: 1 },
  { id: "astPct", label: "Assist %", get: ref("ast_pct"), unit: "%", digits: 1 },
  { id: "tovPct", label: "Turnover %", get: ref("tov_pct"), unit: "%", digits: 1 },
];
const LATE: Figure[] = [
  { id: "lateEfg", label: "Late-clock eFG% (regular season)", get: track("lateEfg"), unit: "frac%", digits: 1 },
  { id: "lateShare", label: "Late-clock share of his shots (regular season)", get: track("lateFgaShare"), unit: "frac%", digits: 1 },
  { id: "drawnShooting", label: "Shooting fouls drawn per game (regular season)", get: (id, season) => perGame(id, season, "drawn_shooting"), unit: "", digits: 1 },
];
const DEFENSE: Figure[] = [
  { id: "stlPct", label: "Steal %", get: ref("stl_pct"), unit: "%", digits: 1 },
  { id: "blkPct", label: "Block %", get: ref("blk_pct"), unit: "%", digits: 1 },
  { id: "drbPct", label: "Defensive rebound %", get: ref("drb_pct"), unit: "%", digits: 1 },
  { id: "fouls100", label: "Fouls per 100 possessions", get: ref("pf_per_poss"), unit: "", digits: 1 },
  { id: "difPct", label: "Defended-shot difference (dif%, pts of FG%; lower = opponents shot worse)", get: track("difPct"), unit: "", digits: 1 },
  { id: "dfga100", label: "Shots defended per 100", get: track("dfga100"), unit: "", digits: 1 },
  { id: "rimDifPct", label: "Rim difference (rim_dif%)", get: track("rimDifPct"), unit: "", digits: 1 },
  { id: "rimDfga100", label: "Rim shots defended per 100", get: track("rimDfga100"), unit: "", digits: 1 },
];

function perGame(athleteId: string, season: string, key: string, phase: Phase = "regular"): number | null {
  const line = bbref[athleteId]?.[season]?.[phase];
  const value = num(line?.[key]);
  const games = num(line?.G);
  return value === null || !games ? null : value / games;
}

/** Percentile of each figure-season among pool players with a value. */
const percentileCache = new Map<string, number[]>();
function percentile(figure: Figure, season: string, value: number): number {
  const key = `${figure.id}|${season}`;
  let values = percentileCache.get(key);
  if (!values) {
    values = pool.map((id) => figure.get(id, season)).filter((entry): entry is number => entry !== null);
    percentileCache.set(key, values);
  }
  const below = values.filter((entry) => entry < value).length;
  const equal = values.filter((entry) => entry === value).length;
  return Math.round((100 * (below + equal / 2)) / values.length);
}

function shown(figure: Figure, value: number | null): string {
  if (value === null) return "n/a";
  if (figure.unit === "frac%") return `${(100 * value).toFixed(figure.digits)}%`;
  if (figure.unit === "%") return `${value.toFixed(figure.digits)}%`;
  return value.toFixed(figure.digits);
}

type Cell = { value: number | null; percentile: number | null; text: string };
function cells(figure: Figure, athleteId: string): Record<string, Cell> {
  return Object.fromEntries(
    SEASONS.map((season) => {
      const value = figure.get(athleteId, season);
      const p = value === null ? null : percentile(figure, season, value);
      return [LABEL[season], { value, percentile: p, text: value === null ? "n/a" : `${shown(figure, value)} [p${p}]` }];
    }),
  );
}

// ---------------------------------------------------------------------------
// Sheets
// ---------------------------------------------------------------------------

const SUFFIX = /^(jr\.?|sr\.?|ii|iii|iv|v)$/i;
const familyName = (name: string) => {
  const parts = name.split(" ").filter((part) => !SUFFIX.test(part));
  return `${parts.at(-1)} ${parts.slice(0, -1).join(" ")}`.toLowerCase();
};

const top = [...ranking.players].sort((a, b) => b.scorePrePanel - a.scorePrePanel).slice(0, 40);
top.sort((a, b) => familyName(a.name).localeCompare(familyName(b.name)));

const round = (value: number | null, digits: number) => (value === null ? null : Number(value.toFixed(digits)));
const sheets = top.map((row) => {
  const player = playerById.get(row.athleteId);
  const id = row.athleteId;
  const seasonUse = (season: string) => {
    const line = player?.seasons[season]?.regular;
    return { games: line?.games ?? 0, minutes: Math.round(line?.minutes ?? 0) };
  };
  const runs = ["2024", "2025", "2026"]
    .map((season) => {
      const po = bbref[id]?.[season]?.playoff;
      const rs = bbref[id]?.[season]?.regular;
      if (!po || !(num(po.MP) ?? 0)) return null;
      const delta = (key: string, scale = 1) => {
        const a = num(po[key]);
        const b = num(rs?.[key]);
        return a === null || b === null ? null : round((a - b) * scale, 1);
      };
      return {
        season: LABEL[season],
        team: po.team,
        games: num(po.G),
        minutes: num(po.MP),
        change: {
          usagePct: delta("usg_pct"),
          tsPct: delta("ts_pct", 100),
          tovPct: delta("tov_pct"),
          ftRatePct: delta("fta_per_fga_pct", 100),
          pointsPer75: delta("pts_per_poss", 0.75),
        },
        shootingFoulsDrawnPerGame: round(perGame(id, season, "drawn_shooting", "playoff"), 1),
      };
    })
    .filter((run) => run !== null);
  const positions = (season: string) => {
    const line = bbref[id]?.[season]?.regular;
    const split = [1, 2, 3, 4, 5].map((n) => num(line?.[`pct_${n}`]));
    return split.every((value) => value === null) ? null : Object.fromEntries(["PG", "SG", "SF", "PF", "C"].map((pos, i) => [pos, split[i]]));
  };
  return {
    athleteId: id,
    name: row.name,
    identity: {
      age: row.bio.ageToday,
      height: row.bio.height,
      weightLb: row.bio.weightLb,
      position: row.bio.position,
      team: row.team,
      "2026-27": seasonUse("2027"),
      "2025-26": seasonUse("2026"),
    },
    scalability: Object.fromEntries(SCALABILITY.map((figure) => [figure.label, cells(figure, id)])),
    playoffTranslatability: {
      runs,
      regularSeason: Object.fromEntries(LATE.map((figure) => [figure.label, cells(figure, id)])),
    },
    defensiveVersatility: {
      height: row.bio.height,
      heightIn: row.bio.heightIn,
      figures: Object.fromEntries(DEFENSE.map((figure) => [figure.label, cells(figure, id)])),
      votingShare: Object.fromEntries(
        ["2026", "2025"].map((season) => [LABEL[season], { allDefensive: awards[id]?.[season]?.allDefense ?? null, dpoy: awards[id]?.[season]?.dpoy ?? null }]),
      ),
      positionSplitPct: { "2026-27": positions("2027"), "2025-26": positions("2026") },
    },
  };
});

const evidence = {
  version: 1,
  throughEtDate: dataset.throughEtDate,
  notes: [
    "Top 40 by pre-panel score, in alphabetical order by family name; the order says nothing about the ranking.",
    "No all-in-one metric, awards (other than All-Defensive and DPOY voting share), media ranks, score or rank appear here.",
    "[pNN] is the percentile of the value among the 240 reference-pool players with a value for that figure and season; higher = larger value, not better.",
    "Sources: Basketball Reference advanced, per-100, shooting and play-by-play tables (usage, assist/turnover/steal/block/rebound %, rates, assisted shares, position split, shooting fouls); NBA tracking data, from the copy listed in outside/sources.json (catch-and-shoot and pull-up 3s, on-ball time, potential assists, defended shots, late clock); in-house box lines (games, minutes); Basketball Reference award voting (All-Defensive, DPOY).",
    "Playoff changes are playoff value minus the same season's regular-season value (TS% and FT rate in percentage points, points per 75 from Basketball Reference points per 100 possessions × 0.75). Tracking data are regular season only.",
  ],
  players: sheets,
};
fs.writeFileSync(path.join(folder, "evidence.json"), `${JSON.stringify(evidence, null, 1)}\n`);

// Markdown.
const md: string[] = [
  "# Evidence sheets for the trait panel (548 Top 20, December 2026)",
  "",
  `Data through ${dataset.throughEtDate} (ET). Forty players, alphabetical by family name: the order says nothing about the ranking.`,
  "No all-in-one metric, awards (except All-Defensive and DPOY voting), media ranks, score or rank appear here.",
  "[pNN] = percentile of the value among the 240 reference-pool players with a value for that figure and season. Higher means a larger value, not a better one.",
  "",
];
const sign = (value: number | null, unit = "") => (value === null ? "n/a" : `${value > 0 ? "+" : ""}${value.toFixed(1)}${unit}`);
for (const sheet of sheets) {
  const idn = sheet.identity;
  md.push(`## ${sheet.name}`, "");
  md.push(
    `**Identity.** Age ${idn.age ?? "n/a"}, ${idn.height ?? "height n/a"}, ${idn.weightLb ?? "n/a"} lb, ${idn.position ?? "n/a"}, ${idn.team}. 2026-27: ${idn["2026-27"].games} games, ${idn["2026-27"].minutes} min. 2025-26: ${idn["2025-26"].games} games, ${idn["2025-26"].minutes} min.`,
    "",
  );
  const table = (title: string, rows: Record<string, Record<string, Cell>>) => {
    md.push(`**${title}.**`, "", "| Figure | 2026-27 | 2025-26 |", "|---|---|---|");
    for (const [label, row] of Object.entries(rows)) md.push(`| ${label} | ${row["2026-27"].text} | ${row["2025-26"].text} |`);
    md.push("");
  };
  table("Scalability", sheet.scalability);
  md.push("**Playoff translatability.**", "");
  if (sheet.playoffTranslatability.runs.length) {
    md.push("| Run | Team | G | Min | Δ Usage | Δ TS% | Δ TOV% | Δ FT rate | Δ Pts/75 | Shooting fouls drawn/g |", "|---|---|---|---|---|---|---|---|---|---|");
    for (const run of sheet.playoffTranslatability.runs) {
      md.push(
        `| ${run.season} playoffs | ${run.team} | ${run.games} | ${run.minutes} | ${sign(run.change.usagePct)} | ${sign(run.change.tsPct)} | ${sign(run.change.tovPct)} | ${sign(run.change.ftRatePct)} | ${sign(run.change.pointsPer75)} | ${run.shootingFoulsDrawnPerGame ?? "n/a"} |`,
      );
    }
  } else md.push("No playoff minutes in 2023-24 to 2025-26.");
  md.push("");
  table("Late clock and fouls drawn (regular season)", sheet.playoffTranslatability.regularSeason);
  const def = sheet.defensiveVersatility;
  table(`Defensive versatility (height ${def.height ?? "n/a"})`, def.figures);
  const vote = (season: string) => `All-Defensive ${def.votingShare[season].allDefensive ?? "n/a"}, DPOY ${def.votingShare[season].dpoy ?? "n/a"}`;
  const split = (value: Record<string, number | null> | null) =>
    value === null
      ? "n/a"
      : Object.entries(value)
          .filter(([, share]) => (share ?? 0) > 0)
          .map(([pos, share]) => `${pos} ${share}%`)
          .join(", ") || "n/a";
  md.push(`Voting share: 2025-26 ${vote("2025-26")}; 2024-25 ${vote("2024-25")}.`, "");
  md.push(`Position split (share of minutes): 2026-27 ${split(def.positionSplitPct["2026-27"])}; 2025-26 ${split(def.positionSplitPct["2025-26"])}.`, "");
}
fs.writeFileSync(mdFile, `${md.join("\n")}\n`);
console.log(`Wrote ${sheets.length} sheets: ${sheets.map((sheet) => sheet.name).join(", ")}`);
