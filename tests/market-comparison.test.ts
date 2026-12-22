// The market beside each version on /record. docs/claims-ledger.md promises it "once a
// version has 500 scored games": each published or reference version opens on its own count,
// on its own scored seals and the lines stored on them, and until then shows only that count.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarketByVersion, type MarketEntry } from "@/components/live/RecordParts";
import { impliedHomeProbability } from "@/lib/season/market";
import type { LedgerRow, MarketReference, SealKind, SealRow } from "@/lib/season/types";
import { MARKET_COMPARISON_MIN_GAMES, gameBrier, marketByVersion, versionLedger } from "@/lib/view/record";

const V2M = "live-2026.27-v2m";
const V2 = "live-2026.27-v2";
const V1 = "live-2026.27-v1";

const line = (homeMoneyline: number | null, awayMoneyline: number | null): MarketReference => ({
  provider: "DraftKings",
  homeMoneyline,
  awayMoneyline,
  homeSpread: null,
});
const LINE = line(-150, 130);

const tip = (index: number) => new Date(Date.UTC(2026, 10, 1) + index * 3_600_000).toISOString();

function seal(index: number, modelVersion: string, extra: Partial<SealRow> = {}): SealRow {
  return {
    type: "seal",
    gameId: `g${index}`,
    etDate: tip(index).slice(0, 10),
    tipUtc: tip(index),
    issuedAt: new Date(Date.parse(tip(index)) - 1_800_000).toISOString(),
    modelVersion,
    paramsHash: "p",
    ratingsHash: "r",
    homeId: "2",
    awayId: "17",
    homeWinProbability: 0.6,
    expectedMargin: 1,
    inputsIncomplete: false,
    missingGameIds: [],
    runId: "1",
    market: LINE,
    ...extra,
  };
}

const result = (index: number, homeWon = true): LedgerRow => ({
  type: "result",
  gameId: `g${index}`,
  homeScore: homeWon ? 110 : 100,
  awayScore: homeWon ? 100 : 110,
  recordedAt: tip(index + 3),
});

/** `count` scored games of one version, the last ones of `total` played, as a version that started late has them. */
const seals = (version: string, count: number, total: number, kind: SealKind | undefined = "final") =>
  Array.from({ length: count }, (_, i) => seal(total - count + i, version, kind ? { sealKind: kind } : {}));

const results = (total: number) => Array.from({ length: total }, (_, i) => result(i, i % 3 !== 0));

const markets = (ledger: readonly LedgerRow[], versions = [V2M, V2, V1]) =>
  marketByVersion(versions.map((version) => ({ version, ledger: versionLedger(ledger, version) })));

describe("the market comparison opens version by version", () => {
  it("opens a reference at its own 500th game while the published version is still counting", () => {
    const ledger = [...seals(V2M, 238, 504), ...seals(V2, 500, 504), ...seals(V1, 504, 504, undefined), ...results(504)];
    const [v2m, v2, v1] = markets(ledger);
    expect(v2m).toMatchObject({ version: V2M, scored: 238, comparison: null });
    expect(v2).toMatchObject({ version: V2, scored: 500 });
    expect(v2.comparison?.games).toBe(500);
    expect(v1).toMatchObject({ version: V1, scored: 504 });
    expect(v1.comparison?.games).toBe(504);
  });

  it("stays closed at 499 and opens at 500", () => {
    expect(markets([...seals(V2, 499, 499), ...results(499)], [V2])[0].comparison).toBeNull();
    expect(markets([...seals(V2, 500, 500), ...results(500)], [V2])[0].comparison).not.toBeNull();
  });

  it("does not count games sealed but not final toward 500", () => {
    const ledger = [...seals(V2, 520, 520), ...results(499)];
    expect(markets(ledger, [V2])[0]).toMatchObject({ scored: 499, comparison: null });
  });

  it("scores the model and the market on the same games, and says how many", () => {
    // 500 scored games; ten have no usable line (none stored, or half of one), and leave both numbers.
    const ledger: LedgerRow[] = Array.from({ length: 500 }, (_, i) =>
      seal(i, V2, { sealKind: "final", homeWinProbability: i < 10 ? 0.99 : 0.7, market: i < 5 ? null : i < 10 ? line(-150, null) : LINE }),
    );
    ledger.push(...Array.from({ length: 500 }, (_, i) => result(i, i % 2 === 0)));
    const [v2] = markets(ledger, [V2]);
    const market = impliedHomeProbability(LINE)!;
    expect(v2.scored).toBe(500);
    expect(v2.comparison!.games).toBe(490);
    expect(v2.comparison!.model).toBeCloseTo((gameBrier(0.7, true) + gameBrier(0.7, false)) / 2, 12);
    expect(v2.comparison!.market).toBeCloseTo((gameBrier(market, true) + gameBrier(market, false)) / 2, 12);
  });

  it("uses the line stored on the seal each version is scored on, not another seal's or version's", () => {
    const early = line(-300, 250);
    const late = line(110, -130);
    const ledger: LedgerRow[] = [];
    for (let i = 0; i < 500; i += 1) {
      ledger.push(seal(i, V1, { market: early }));
      ledger.push(seal(i, V2, { sealKind: "morning", market: early }));
      ledger.push(seal(i, V2, { sealKind: "final", market: late }));
      ledger.push(result(i));
    }
    const [v2, v1] = markets(ledger, [V2, V1]);
    expect(v2.comparison!.market).toBeCloseTo(gameBrier(impliedHomeProbability(late)!, true), 12);
    expect(v1.comparison!.market).toBeCloseTo(gameBrier(impliedHomeProbability(early)!, true), 12);
  });

  it("has nothing to show for a version whose scored seals stored no line", () => {
    const ledger = [...seals(V2, 500, 500).map((row) => ({ ...row, market: null })), ...results(500)];
    expect(markets(ledger, [V2])[0]).toEqual({ version: V2, scored: 500, comparison: null });
  });
});

/** The panel's text as a reader gets it. */
function panel(entries: MarketEntry[]): string {
  return renderToStaticMarkup(createElement(MarketByVersion, { entries }))
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

const entry = (short: string, label: string, scored: number, comparison: MarketEntry["comparison"] = null): MarketEntry => ({
  version: `live-2026.27-${short}`,
  short,
  label,
  scored,
  comparison,
});

describe("the market panel on /record", () => {
  const closed = panel([entry("v2m", "v2m published", 77), entry("v2", "v2 reference", 341), entry("v1", "v1 no injuries", 345)]);
  const open = panel([
    entry("v2m", "v2m published", 238),
    entry("v2", "v2 reference", 500, { games: 498, model: 0.2121, market: 0.2099 }),
    entry("v1", "v1 no injuries", 504, { games: 504, model: 0.2188, market: 0.2101 }),
  ]);

  it("shows only each version's count before any opens", () => {
    expect(closed).toContain(`Opens for each version at its ${MARKET_COMPARISON_MIN_GAMES}th game`);
    expect(closed).toContain("v2m published 77 of 500 games");
    expect(closed).toContain("v2 reference 341 of 500 games");
    expect(closed).toContain("v1 no injuries 345 of 500 games");
    expect(closed).not.toMatch(/0\.\d/);
    expect(closed).not.toContain("Market Brier");
  });

  it("shows an open version's two numbers with their count, and the others still counting", () => {
    expect(open).toContain("v2m published 238 of 500 games");
    expect(open).toContain("v2 reference v2 Brier 0.212 Market Brier 0.210 On 498 of its 500 scored games, those with a stored line.");
    expect(open).toContain("v1 no injuries v1 Brier 0.219 Market Brier 0.210 On 504 of its 504 scored games");
    expect(open).not.toContain("v2m Brier");
    expect(open).toContain("lower is better");
  });

  it("draws no conclusion: no difference, no winner, no betting words", () => {
    for (const text of [closed, open]) {
      expect(text).not.toMatch(/\b(?:ahead|behind|beats?|gap|better than|worse than|closer|edge|odds|value|bet|pick)\b/i);
      expect(text).not.toMatch(/[+−-]0\.\d/);
    }
  });

  it("is given every published and reference version, and none in testing", () => {
    const page = readFileSync("src/app/record/page.tsx", "utf8");
    expect(page).toContain("const versions = [liveState.modelVersion, ...referenceVersionsOf(liveState)];");
    expect(page).toContain("marketByVersion(records)");
    expect(page).toContain("<MarketByVersion entries={markets} />");
  });

  it("follows the claims ledger, which states the rule per version", () => {
    const ledger = readFileSync("docs/claims-ledger.md", "utf8").replace(/\s+/g, " ");
    expect(ledger).toContain("Once a version has 500 scored games, `/record` shows the market's Brier beside the model's");
    expect(ledger).toContain("Each published or reference version opens on its own count");
  });
});
