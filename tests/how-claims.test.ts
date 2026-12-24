// The test figures and the known issues are stated twice, on /how-it-works and in the full method.
// docs/claims-ledger.md (live section): the figures come from the frozen result, every use of them
// carries the disclosures, and both pages name the same defects.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hillSummary } from "@/lib/view/charts/hill";
import { chartPair } from "@/lib/view/charts/team";
import injury from "../docs/live/evaluation-injury.json";

const read = (...parts: string[]) =>
  readFileSync(path.join("src", "app", "how-it-works", ...parts), "utf8")
    .replace(/&apos;|’/g, "'")
    .replace(/\{" "\}/g, " ")
    .replace(/<\/?(?:SiteLink|Version|Season|strong|a)\b[^>]*>/g, "")
    .replace(/\s+/g, " ");
const short = read("page.tsx");
const method = read("method", "page.tsx");

describe("How it tested", () => {
  it("prints the frozen result, not a copy of it", () => {
    expect(injury.games).toBe(2460);
    expect(injury.reportedOnly.overall.injury.brier.toFixed(3)).toBe("0.201");
    expect(injury.reportedOnly.overall.plain.brier.toFixed(3)).toBe("0.206");
    expect(short).not.toMatch(/0\.20[16]/);
    expect(short).not.toContain("2,460");
  });

  it("carries the disclosures the ledger asks of every use", () => {
    for (const phrase of [
      "by the first model to count injuries",
      "Two seasons are thin, and both had been seen when the model's form was chosen",
      "The test covers the seal an hour before tip, not the rules added since",
      "The market stayed ahead on the games with a stored line, and no claim is made against it",
      "is the real test",
    ]) {
      expect(short, phrase).toContain(phrase);
    }
    for (const phrase of ["Not an untouched holdout.", "Two test seasons are thin", "the test covers the policy as registered (revision 0)", "The market stayed ahead.", "No claim is made against the market"]) {
      expect(method, phrase).toContain(phrase);
    }
  });
});

describe("Known issues", () => {
  it("are the same three on both pages", () => {
    const pairs = [
      ["A player still expected out in April costs his team every simulated playoff game.", "a player still expected to be out when the regular season ends costs his team in every playoff game"],
      ["can stay counted after he leaves the team or the rotation", "can stay counted as out after he has left the team or the rotation"],
      ["The table always assumes one more missed game.", "it assumes he misses at least one more game"],
    ];
    for (const [brief, full] of pairs) {
      expect(short).toContain(brief);
      expect(method).toContain(full);
    }
  });
});

describe("How far a game can land from the margin", () => {
  // The model's own spread is about 11 points; the season's real margins scatter wider, nearer 13.
  // So the figure is always what 548 expects, never what games do.
  const spreadTalk = /two (?:games |finals )?(?:of|in|out of) three|points either side|points of (?:that|its) /i;
  const expected = /\b(?:548|the model) (?:expects|allows for)\b/i;
  const claims = (text: string) => text.split(/(?<=[.?!"`])\s/).filter((sentence) => spreadTalk.test(sentence));

  it("is said as the model's expectation, on both pages and under the hill", () => {
    const words = readFileSync(path.join("src", "lib", "view", "how-page.ts"), "utf8");
    const island = read("Calculation.tsx");
    const hill = hillSummary({ pair: chartPair("28", "29"), expectedMargin: 5.8, spread: 11.2, percents: { away: 30, home: 70 } });
    expect(claims(hill), "the hill in words").toHaveLength(1);
    expect(claims(short), "the Luck row").toHaveLength(1);
    for (const sentence of [short, method, island, words, hill].flatMap(claims)) expect(sentence).toMatch(expected);
  });

  it("is worked out from the forecast, not typed in", () => {
    expect(short).toContain("548 allows for about ${Math.round(spread)} points either side");
    expect(`${short} ${method}`).not.toMatch(/\b11 points/);
  });
});
