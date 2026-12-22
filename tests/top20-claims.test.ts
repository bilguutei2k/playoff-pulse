// The 548 Top 20's copy follows docs/claims-ledger.md ("548 Top 20 (editorial ranking; display
// only)"): the page's source and its data (page.json, which carries the lead's commentary)
// never claim that the ranking is validated, tested or predictive, that the eye test is film
// study, that it is the 548 score's ranking or that it feeds the forecast; and the required
// disclosures stay on the page.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const LEDGER = "docs/claims-ledger.md";
const PAGE_DIR = path.join("src", "app", "top-20");

/** Text as a reader gets it: entities decoded, line breaks and indents as one space. */
function readable(text: string): string {
  return text
    .replace(/&apos;|&#39;|&rsquo;|’/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/\{" "\}/g, " ")
    .replace(/\s+/g, " ");
}

const sources = [
  ...readdirSync(PAGE_DIR)
    .filter((name) => /\.(ts|tsx)$/.test(name))
    .map((name) => ({ file: path.join(PAGE_DIR, name), text: readable(readFileSync(path.join(PAGE_DIR, name), "utf8")) })),
  { file: "data/rankings/2026-12/page.json", text: readable(readFileSync("data/rankings/2026-12/page.json", "utf8")) },
];

/** A claim allowed only when negated within the 60 characters before it. */
const NEGATED_ONLY: Array<{ form: string; pattern: RegExp }> = [
  { form: "validated", pattern: /\bvalidated\b/gi },
  { form: "predictive", pattern: /\bpredictive\b/gi },
  { form: "tested (as a claim about the ranking)", pattern: /\b(?:ranking|list|score) (?:is|was|has been) tested\b/gi },
  { form: "film study", pattern: /\bfilm stud(?:y|ies)\b/gi },
  { form: "ranks players reliably / a reliable ranking", pattern: /\branks players reliably\b|\breliable ranking\b/gi },
  { form: "feeds / changes the forecast", pattern: /\b(?:feeds|changes|moves|improves) the (?:forecast|injury model|record)\b/gi },
];
const NEGATION = /\b(?:not|no|never|nothing|nor|without|isn't|is not)\b/i;

/** Never allowed, negated or not. */
const BANNED: Array<{ form: string; pattern: RegExp }> = [
  { form: "the 548 score's ranking", pattern: /\b548 score(?:'s)? (?:ranking|top 20)\b/i },
  { form: "predicts who will win", pattern: /\bpredicts? (?:who|the champion|the title|playoff)/i },
  { form: "a gap under a point is meaningful", pattern: /\b(?:clearly|meaningfully|significantly) (?:ahead|better|behind)\b/i },
  { form: "an outside reviewer's name", pattern: /\b(?:Gemini|Neon|Astra|GPT|Codex)\b/ },
];

describe("548 Top 20 copy follows the claims ledger", () => {
  it("scans the page and its data", () => {
    expect(sources.map((source) => source.file)).toEqual(expect.arrayContaining([path.join(PAGE_DIR, "page.tsx"), "data/rankings/2026-12/page.json"]));
  });

  it.each(NEGATED_ONLY)("says \"$form\" only when negated", ({ pattern }) => {
    const hits: string[] = [];
    for (const { file, text } of sources) {
      for (const match of text.matchAll(pattern)) {
        const before = text.slice(Math.max(0, (match.index ?? 0) - 60), match.index);
        if (!NEGATION.test(before)) hits.push(`${file}: …${before}${match[0]}`);
      }
    }
    expect(hits, `Overstating copy; see ${LEDGER}, "548 Top 20"`).toEqual([]);
  });

  it.each(BANNED)("never says \"$form\"", ({ pattern }) => {
    expect(sources.filter(({ text }) => pattern.test(text)).map(({ file }) => file)).toEqual([]);
  });

  it("keeps the required disclosures on the page", () => {
    const page = sources.find((source) => source.file.endsWith("page.tsx"))?.text ?? "";
    for (const phrase of [
      "This is an editorial ranking, not a forecast.",
      "The 548 score is one input among several.",
      "There is no registered test. Nothing here is validated or predictive",
      "not film study",
      "Gaps under about a point mean little",
      "The rank follows the published score exactly",
      "The photographs are ESPN headshots.",
      "What changed since the December 1 edition",
      "ranked at full health",
    ]) {
      expect(page, phrase).toContain(phrase);
    }
  });

  it("keeps the disclosures a reader needs in the section on /rankings", () => {
    const section = sources.find((source) => source.file.endsWith("TopTwentySection.tsx"))?.text ?? "";
    for (const phrase of [
      "This is an editorial ranking, not a forecast.",
      "The 548 score is one input among several.",
      "gaps under about a point mean little",
      "ranked at full health",
      "The photographs are ESPN headshots.",
      'href="/top-20"',
    ]) {
      expect(section, phrase).toContain(phrase);
    }
    expect(readFileSync(path.join("src", "app", "rankings", "page.tsx"), "utf8")).toContain("<TopTwentySection");
  });

  it("catches an overstatement, so a regression fails", () => {
    const text = "The 548 Top 20 is validated against film study and the 548 score's ranking.";
    expect(NEGATED_ONLY.some(({ pattern }) => [...text.matchAll(pattern)].some((match) => !NEGATION.test(text.slice(0, match.index))))).toBe(true);
    expect(BANNED.some(({ pattern }) => pattern.test(text))).toBe(true);
  });

  it("the ledger has the section", () => {
    expect(readFileSync(LEDGER, "utf8")).toContain("## 548 Top 20 (editorial ranking; display only)");
  });
});
