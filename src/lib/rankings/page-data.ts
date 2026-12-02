// The shape of data/rankings/{month}/page.json, written by scripts/rankings/build-page-data.ts
// and read by src/app/top-20/page.tsx: only what the 548 Top 20 page shows, every figure
// already computed (the page does no arithmetic), and the commentary file's shape. Pure
// types plus one reader that checks the commentary.

export type PillarKey = "impact" | "production" | "winning" | "eyeTest";
export const PILLAR_KEYS: readonly PillarKey[] = ["impact", "production", "winning", "eyeTest"];
export const PILLAR_NAMES: Record<PillarKey, string> = { impact: "Impact", production: "Production", winning: "Winning", eyeTest: "Eye test" };

export type FamilyKey = "box" | "plusMinus" | "hybrid";

/** data/rankings/{month}/commentary.json, written by the lead. */
export type Commentary = {
  edition: string;
  standfirst: string;
  intro: string[];
  players: Record<string, { kicker: string; body: string; why: string }>;
  justMissed: Record<string, string>;
  omissions: Array<{ athleteId: string; note: string }>;
  disagreements: string[];
  statusNotes: Array<{ athleteId: string; note: string }>;
};

/** Problems with a commentary file for the given top 20 (athlete IDs in order); empty when usable. */
export function commentaryProblems(raw: unknown, top20: readonly string[]): string[] {
  const problems: string[] = [];
  const c = raw as Partial<Commentary> | null;
  if (!c || typeof c !== "object") return ["commentary is not an object"];
  const text = (value: unknown) => typeof value === "string" && value.trim().length > 0;
  if (!text(c.standfirst)) problems.push("standfirst missing");
  for (const key of ["intro", "disagreements"] as const) if (!Array.isArray(c[key]) || !c[key]?.every(text)) problems.push(`${key} must be an array of paragraphs`);
  if (!c.players || typeof c.players !== "object") problems.push("players missing");
  for (const id of top20) {
    const entry = c.players?.[id];
    for (const field of ["kicker", "body", "why"] as const) if (!entry || !text(entry[field])) problems.push(`player ${id} lacks ${field}`);
  }
  if (!c.justMissed || typeof c.justMissed !== "object") problems.push("justMissed missing");
  for (const key of ["omissions", "statusNotes"] as const) {
    if (!Array.isArray(c[key]) || !c[key]?.every((row) => row && text(row.athleteId) && text(row.note))) problems.push(`${key} must be rows of athleteId and note`);
  }
  return problems;
}

export type StatusChip = { kind: "out-long" | "out"; label: string; detail: string };

export type SeasonRow = {
  season: string;
  games: number;
  minutesPerGame: number | null;
  points: number | null;
  rebounds: number | null;
  assists: number | null;
  steals: number | null;
  blocks: number | null;
  ts: number | null;
  fg3: number | null;
  bpm: number | null;
  epm: number | null;
  epmKind: string;
  box548: number | null;
  onCourt548: number | null;
};

export type WorkingRow = {
  id: string;
  label: string;
  /** His weight after any redistribution. */
  weight: number;
  /** The value behind the score (after recency weighting, age curve and shrinkage where they apply). */
  value: number | null;
  /** z against the pool, the anchored score, or for the panel its points. */
  poolScore: number | null;
  kind: "z" | "anchored" | "points";
  /** Points before the load factor. */
  points: number;
  missing: string | null;
};

export type WorkingGroup = {
  pillar: PillarKey;
  label: string;
  /** Published pillar points (after the load factor). */
  points: number;
  pointsBeforeLoad: number;
  /** Impact only: its three families. */
  families?: Array<{ id: FamilyKey; label: string; weight: number; z: number | null; metrics: string; points: number; rows: WorkingRow[] }>;
  rows: WorkingRow[];
};

export type GraderView = {
  grader: string;
  label: string;
  /** The grader's reader-facing name ("Claude Fable"). */
  name: string;
  grades: { scalability: number; playoff: number; defense: number };
  notes: Partial<Record<"scalability" | "playoff" | "defense", string>>;
};

export type Card = {
  rank: number;
  athleteId: string;
  name: string;
  team: string;
  teamId: string;
  position: string | null;
  age: number | null;
  height: string | null;
  record: { wins: number; losses: number } | null;
  status: StatusChip | null;
  headshot: string | null;
  initials: string;
  score: number;
  scorePrePanel: number;
  prePanelRank: number;
  arithmetic: { base: number; pillars: Record<PillarKey, number>; availabilityCost: number; outLongCost: number; score: number };
  /** In the 240-player reference pool. Pool ranks are computed among pool players only. */
  inPool: boolean;
  /** Pool rank (1 = best of 240); null for a player outside the pool. */
  pillarRanks: Record<PillarKey, number | null>;
  familyRanks: Record<FamilyKey, number | null>;
  /** Pillar points relative to the pool's best in that pillar, 0 to 1, for the meters. */
  pillarShare: Record<PillarKey, number>;
  poolSize: number;
  commentary: { kicker: string; body: string; why: string } | null;
  seasons: SeasonRow[];
  score548: {
    score: number | null;
    box: number | null;
    onCourt: number | null;
    impact: number | null;
    poolRank: number | null;
    poolOf: number;
    end2025_26: { label: string; score: number; box: number; onCourt: number } | null;
  };
  working: WorkingGroup[];
  load: { minutesPerGame: number | null; factor: number };
  availability: { share: number | null; factor: number; cost: number; outLong: boolean; outLongCost: number };
  playoffRuns: Array<{ season: number; regularBpm: number; expected: number; actual: number; minutes: number; lift: number }>;
  series: Array<{ season: number; team: string; round: string; opponent: string; won: boolean | null; result: string; played: boolean; minutes: number | null }>;
  awards: Array<{ season: string; allNba: number; mvp: number; dpoy: number; allDefense: number; games: number }>;
  media: { ranks: Array<{ list: string; outlet: string; rank: number | null }>; mean: number | null; lists: number; consensusRank: number | null };
  panel: { points: number; graders: GraderView[]; differ: Array<"scalability" | "playoff" | "defense"> } | null;
};

export type CompactRow = {
  rank: number;
  athleteId: string;
  name: string;
  team: string;
  teamId: string;
  score: number;
  pillars: Record<PillarKey, number>;
  headshot: string | null;
  initials: string;
  note: string | null;
  inPool: boolean;
};

export type CompareRow = {
  athleteId: string;
  name: string;
  team: string;
  teamId: string;
  rank: number | null;
  score: number | null;
  prePanelRank: number | null;
  mediaMean: number | null;
  mediaLists: number;
  mediaRank: number | null;
  score548Rank: number | null;
  omission: boolean;
};

export type VariantView = {
  id: string;
  label: string;
  changes: string;
  enter: Array<{ name: string; rank: number }>;
  leave: Array<{ name: string; rank: number | null }>;
  moves: Array<{ name: string; from: number; to: number }>;
  top5: Array<{ name: string; score: number }>;
  list: Array<{ rank: number; athleteId: string; name: string; team: string; teamId: string; score: number; publishedRank: number | null }>;
};

export type PageData = {
  edition: string;
  editionLabel: string;
  throughEtDate: string;
  throughLabel: string;
  question: string;
  commentarySource: string;
  standfirst: string;
  intro: string[];
  disagreements: string[];
  poolSize: number;
  method: {
    c: number;
    base: number;
    targetTopPrePanel: number;
    anchoredTop: number;
    pillars: Array<{ key: PillarKey; name: string; weight: number; components: Array<{ label: string; weight: number }> }>;
    impactFamilies: Array<{ id: FamilyKey; label: string; metrics: Array<{ label: string; weight: number; kind: string }> }>;
    recency: Array<{ season: string; factor: number }>;
    playoffMinuteFactor: number;
    ageBands: Array<{ label: string; adjustment: number }>;
    shrinkK: number;
    onOffShrinkK: number;
    productionShrinkK: number;
    teamSuccessShrinkGames: number;
    liftShrinkMinutes: number;
    lift: { a: number; b: number; n: number };
    resume: { rounds: Array<{ round: string; value: number }>; recency: Array<{ season: string; factor: number }> };
    awards: { seasons: Array<{ season: string; weight: number }>; allNbaWeight: number; mvpWeight: number; minGames: number };
    panel: { center: number; pointsPerGrade: number; bound: number };
    loadMinutes: number;
    availability: { base: number; slope: number; absenceCap: number; seasons: Array<{ season: string; factor: number }>; outLongFactor: number };
    mediaLists: Array<{ id: string; outlet: string; url: string; published: string }>;
    unrankedRank: number;
    prePanelTop: Array<{ name: string; score: number }>;
    gap20to22: number;
  };
  cards: Card[];
  justMissed: CompactRow[];
  compare: CompareRow[];
  omissions: Array<{ athleteId: string; name: string; team: string; teamId: string; rank: number | null; score: number | null; note: string }>;
  status: {
    asOf: string;
    rule: string;
    outLong: Array<{ athleteId: string; name: string; team: string; teamId: string; rank: number; injury: string; expectedReturn: string; source: string; sourceDate: string; cost: number; note: string | null }>;
    /** The commentary's status notes on players not counted as out long. */
    others: Array<{ athleteId: string; name: string; team: string; teamId: string; rank: number; note: string }>;
    outForSeason: Array<{ name: string; reason: string }>;
  };
  variants: VariantView[];
  sources: Array<{ name: string; what: string; url: string }>;
  limits: { graderNotes: Array<{ grader: string; note: string }> };
};
