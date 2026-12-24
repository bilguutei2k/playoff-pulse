// The two tables of /record that set the versions' records side by side, and the words under
// the big figure: each version's own numbers, absent ones said and never guessed.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Calibration, Progress, VersionsTable, progressTitle } from "@/components/live/RecordParts";
import type { RecordSummary } from "@/lib/season/types";
import type { CalibrationBin } from "@/lib/view/record";
import {
  favoritesNote,
  favoritesWon,
  measureRows,
  missedCount,
  scoredCount,
  versionRole,
  versionRows,
  type RecordEntry,
} from "@/lib/view/record-measures";

const summary = (extra: Partial<RecordSummary> = {}): RecordSummary => ({
  modelVersion: "live-2026.27-v2m",
  sealed: 79,
  scored: 77,
  pending: 2,
  missed: 0,
  incomplete: 0,
  noFinalSeal: 0,
  brier: 0.22824,
  logLoss: 0.6539,
  accuracy: 0.6753,
  baselineBrier: 0.2512,
  morningBrier: 0.227,
  originalMorningBrier: 0.2271,
  originalMorningCount: 77,
  reissuedBrier: null,
  reissuedCount: 0,
  latestPreFinalBrier: 0.2271,
  latestPreFinalCount: 77,
  referenceModelVersion: "live-2026.27-v1",
  referenceBrier: 0.2219,
  smallSample: true,
  ...extra,
});

const entry = (extra: Partial<RecordEntry> = {}): RecordEntry => ({
  version: "live-2026.27-v2m",
  short: "v2m",
  published: true,
  injuries: true,
  record: summary(),
  ledger: { scored: [], pending: [], missed: [] },
  favorites: { decided: 77, won: 52, expected: 51.4 },
  since: "2026-12-12",
  ...extra,
});

const v1 = entry({
  version: "live-2026.27-v1",
  short: "v1",
  published: false,
  injuries: false,
  record: summary({ modelVersion: "live-2026.27-v1", noFinalSeal: null, referenceModelVersion: null, referenceBrier: null }),
});
const unpublished = entry({ version: "x-v3", short: "v3", published: false, record: null, favorites: { decided: 0, won: 0, expected: 0 }, since: null });

const value = (rows: Array<{ label: string; values: Array<string | null> }>, label: string) => rows.find((row) => row.label === label)!.values;

describe("the big figure", () => {
  it("counts favorites and what their chances expected", () => {
    expect(favoritesWon({ decided: 77, won: 52, expected: 51.4 })).toBe("52 of 77");
    expect(favoritesNote({ decided: 77, won: 52, expected: 51.4 }, 77)).toBe("Favorites won, 51 expected");
    expect(favoritesNote({ decided: 77, won: 52, expected: 51.5 }, 77)).toBe("Favorites won, 52 expected");
  });
  it("says how many exactly even games it leaves out", () => {
    expect(favoritesNote({ decided: 76, won: 52, expected: 51.4 }, 77)).toBe("Favorites won, 51 expected, 1 even not counted");
  });
  it("waits for the first final", () => {
    expect(favoritesWon({ decided: 0, won: 0, expected: 0 })).toBe("–");
    expect(favoritesNote({ decided: 0, won: 0, expected: 0 }, 0)).toBe("Favorites won, after the first final");
  });
});

describe("the versions side by side", () => {
  it("has the drawn rows, in the order the versions are given", () => {
    const rows = versionRows([entry(), v1]);
    expect(rows.map((row) => row.label)).toEqual([
      "Games scored",
      "Favorites won",
      "548 expected",
      "Brier",
      "Baseline Brier",
      "Missed",
      "No final seal",
      "Incomplete inputs",
    ]);
    expect(rows.map((row) => row.values[0])).toEqual(["77", "52", "51", "0.228", "0.251", "0", "0", "0"]);
  });
  it("tells zero from never and from not yet", () => {
    expect(value(versionRows([entry(), v1, unpublished]), "No final seal")).toEqual(["0", "n/a", "–"]);
    expect(value(measureRows([entry(), v1, unpublished]), "No final seal")).toEqual(["0", "Seals once", null]);
    expect(value(versionRows([unpublished]), "Favorites won")).toEqual(["–"]);
    expect(value(versionRows([unpublished]), "Brier")).toEqual(["–"]);
  });
  it("keeps the count beside each morning, reissued and pre-final score", () => {
    const rows = measureRows([entry(), v1]);
    expect(value(rows, "Original morning seals' Brier")).toEqual(["0.227 (n=77)", "Seals once"]);
    expect(value(rows, "Reissued seals' Brier")).toEqual(["– (n=0)", "Seals once"]);
    expect(value(rows, "Reference Brier")).toEqual(["0.222", "Not stored"]);
    expect(value(rows, "548 expected")).toEqual(["51.4", "51.4"]);
    expect(value(rows, "Accuracy")).toEqual(["68%", "68%"]);
  });
  it("falls back to the ledger's counts for a version no state carries yet", () => {
    expect(scoredCount(unpublished)).toBe(0);
    expect(missedCount(unpublished)).toBe(0);
    expect(scoredCount(entry())).toBe(77);
  });
  it("names each version by its part", () => {
    expect([entry(), entry({ published: false }), v1].map(versionRole)).toEqual(["published", "reference", "no injuries"]);
    const html = renderToStaticMarkup(createElement(VersionsTable, { entries: [entry(), v1] }));
    expect(html).toContain("since Dec 12");
    expect(html).toContain("no injuries");
  });
});

describe("the way to 500 games", () => {
  const text = (scored: number) => renderToStaticMarkup(createElement(Progress, { scored })).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  it("opens calibration at 100 and the market comparison at 500, never before", () => {
    expect(text(0)).toContain("Calibration opens");
    expect(text(99)).toContain("Calibration opens");
    expect(text(100)).toContain("Calibration open ");
    expect(text(499)).toContain("Market comparison opens");
    expect(text(500)).toContain("Market comparison open ");
  });
  it("titles itself with the count, and past 500 without a total", () => {
    const at = (scored: number) => progressTitle(entry({ record: summary({ scored }) }));
    expect(at(0)).toBe("0 of 500 games");
    expect(at(77)).toBe("77 of 500 games");
    expect(at(500)).not.toContain("of 500");
    expect(at(612)).toContain("612");
  });
});

describe("calibration", () => {
  const bins: CalibrationBin[] = [
    { from: 0.5, to: 0.6, count: 60, forecast: 0.55, observed: 0.6 },
    { from: 0.6, to: 0.7, count: 9, forecast: 0.65, observed: 0.5 },
  ];
  const html = (scored: number) => renderToStaticMarkup(createElement(Calibration, { bins, scored, short: "v2m" }));
  it("shows no number before 100 scored games, only the count", () => {
    expect(html(99)).toContain("Opens at 100 games.");
    expect(html(99)).toContain("99 of v2m");
    expect(html(99)).not.toContain("60%");
  });
  it("shows the bins from 100, a thin one marked, with the small-sample words", () => {
    expect(html(100)).toContain("50 to 60%");
    expect(html(100)).toContain("re-cal-thin");
    expect(html(100)).toContain("Small sample: 100 scored games");
    expect(html(500)).not.toContain("Small sample");
  });
});
