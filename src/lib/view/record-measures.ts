// The rows of the two tables that set the versions' records side by side on /record: the short
// one the drawing has, and every measure with its definition. Each version's own numbers, as the
// job published them; no difference between versions, and no order by score
// (docs/claims-ledger.md, live section). Pure.

import type { RecordSummary } from "@/lib/season/types";
import type { VersionLedger } from "@/lib/view/record";
import type { FavoriteSummary } from "@/lib/view/record-page";

/** One version on the page: its published record, its ledger rows, and what they say of its favorites. */
export type RecordEntry = {
  version: string;
  /** "v2m". */
  short: string;
  published: boolean;
  /** False for a version without the injury term, which every mention of it must say. */
  injuries: boolean;
  record: RecordSummary | null;
  ledger: VersionLedger;
  favorites: FavoriteSummary;
  /** ET date of its first seal, or null before it has one. */
  since: string | null;
};

const NONE = "–";
const fixed = (value: number | null | undefined) => (value === null || value === undefined ? null : value.toFixed(3));
const count = (value: number | null | undefined) => (value === null || value === undefined ? null : String(value));
/** A Brier score with the number of games behind it; null before a state has the split. */
const withCount = (value: number | null | undefined, games: number | undefined) =>
  games === undefined ? null : `${fixed(value) ?? NONE} (n=${games})`;
const percent = (value: number | null | undefined) => (value === null || value === undefined ? null : `${Math.round(value * 100)}%`);

/** What a version is called beside its short name, as in the tabs: "published", "reference" or "no injuries". */
export const versionRole = (entry: Pick<RecordEntry, "published" | "injuries">) =>
  entry.published ? "published" : entry.injuries ? "reference" : "no injuries";

/** Scored games: the published count, or the ledger's until a state carries the version. */
export const scoredCount = (entry: Pick<RecordEntry, "record" | "ledger">) => entry.record?.scored ?? entry.ledger.scored.length;
export const missedCount = (entry: Pick<RecordEntry, "record" | "ledger">) => entry.record?.missed ?? entry.ledger.missed.length;

/** "51": how many favorites the seals expected to win, in whole games. */
export const expectedWins = (favorites: FavoriteSummary) => String(Math.round(favorites.expected));

/** "52 of 77", or a dash before the first final. */
export const favoritesWon = (favorites: FavoriteSummary) => (favorites.decided === 0 ? NONE : `${favorites.won} of ${favorites.decided}`);

/** Under the big figure: what the chances expected, and the exactly even games it leaves out. */
export function favoritesNote(favorites: FavoriteSummary, scored: number): string {
  if (favorites.decided === 0) return "Favorites won, after the first final";
  const even = scored - favorites.decided;
  return `Favorites won, ${expectedWins(favorites)} expected${even > 0 ? `, ${even} even not counted` : ""}`;
}

export type MeasureRow = { label: string; values: string[] };

/** The short table, as drawn. "n/a": a version that seals once has no final seal to miss. */
export function versionRows(entries: readonly RecordEntry[]): MeasureRow[] {
  const rows: Array<[string, (entry: RecordEntry) => string | null]> = [
    ["Games scored", (entry) => String(scoredCount(entry))],
    ["Favorites won", (entry) => (entry.favorites.decided === 0 ? null : String(entry.favorites.won))],
    ["548 expected", (entry) => (entry.favorites.decided === 0 ? null : expectedWins(entry.favorites))],
    ["Brier", (entry) => fixed(entry.record?.brier)],
    ["Baseline Brier", (entry) => fixed(entry.record?.baselineBrier)],
    ["Missed", (entry) => String(missedCount(entry))],
    ["No final seal", (entry) => (entry.record?.noFinalSeal === null ? "n/a" : count(entry.record?.noFinalSeal))],
    ["Incomplete inputs", (entry) => count(entry.record?.incomplete)],
  ];
  return rows.map(([label, value]) => ({ label, values: entries.map((entry) => value(entry) ?? NONE) }));
}

const SEALS_ONCE = "Seals once";
const twice = (record: RecordSummary, value: string | null) => (record.noFinalSeal === null ? SEALS_ONCE : value);

const MEASURES: Array<{ label: string; note: string; value: (record: RecordSummary, favorites: FavoriteSummary) => string | null }> = [
  { label: "Games sealed", note: "With at least one seal from this version", value: (r) => String(r.sealed) },
  { label: "Scored", note: "Sealed and final", value: (r) => String(r.scored) },
  { label: "Pending", note: "Sealed, waiting for a result", value: (r) => String(r.pending) },
  { label: "Missed", note: "Tipped before a seal; never backfilled", value: (r) => String(r.missed) },
  { label: "Incomplete inputs", note: "Sealed before an earlier result was in; still counted", value: (r) => String(r.incomplete) },
  { label: "No final seal", note: "Scored on the reissued seal, else the original morning seal", value: (r) => twice(r, count(r.noFinalSeal)) },
  { label: "Brier score", note: "Lower is better; an even 50% call scores 0.250", value: (r) => fixed(r.brier) },
  { label: "Baseline Brier", note: "Always the prior home-win rate, same games", value: (r) => fixed(r.baselineBrier) },
  { label: "Log loss", note: "Lower is better", value: (r) => fixed(r.logLoss) },
  { label: "Accuracy", note: "The sealed favorite won", value: (r) => percent(r.accuracy) },
  {
    label: "548 expected",
    note: "The favorites' sealed chances, added up: how many should have won",
    value: (_, favorites) => (favorites.decided === 0 ? null : favorites.expected.toFixed(1)),
  },
  {
    label: "Original morning seals' Brier",
    note: "Morning seals as first issued, on the scored games that have one",
    value: (r) => twice(r, withCount(r.originalMorningBrier, r.originalMorningCount)),
  },
  {
    label: "Reissued seals' Brier",
    note: "Only the scored games whose morning seal was reissued with a report",
    value: (r) => twice(r, withCount(r.reissuedBrier, r.reissuedCount)),
  },
  {
    label: "Latest pre-final seal's Brier",
    note: "The reissued seal when there is one, else the original morning seal",
    value: (r) => twice(r, withCount(r.latestPreFinalBrier, r.latestPreFinalCount)),
  },
  {
    label: "Reference Brier",
    note: "The other version's number stored on each seal, same games",
    value: (r) => (r.referenceModelVersion === null && r.noFinalSeal === null ? "Not stored" : fixed(r.referenceBrier)),
  },
];

/** Every measure with its definition, one value a version; null where a version has none yet. */
export function measureRows(entries: readonly RecordEntry[]): Array<{ label: string; note: string; values: Array<string | null> }> {
  return MEASURES.map(({ label, note, value }) => ({
    label,
    note,
    values: entries.map((entry) => (entry.record ? value(entry.record, entry.favorites) : null)),
  }));
}
