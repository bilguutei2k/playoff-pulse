// Copy about the ratings (the front page, /rankings, About and How it works) follows
// docs/claims-ledger.md, "548 rating on the Elo scale", "Past teams" and "Classic Elo": the 548
// rating is never called an Elo rating, neither number is turned into odds or claimed to be more
// accurate than anything, no past team is said to beat another, FiveThirtyEight is credited, and
// the required disclosures stay where a reader meets the numbers.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLASSIC_SOURCE } from "@/lib/elo/classic";

const LEDGER = "docs/claims-ledger.md";
const PAGE_DIR = path.join("src", "app", "rankings");
const FRONT_PAGE = path.join("src", "app", "page.tsx");
const FRONT_COPY = path.join("src", "lib", "view", "front-copy.ts");
const FRONT_PARTS = path.join("src", "components", "live", "FrontPage.tsx");
const ABOUT = path.join("src", "app", "about", "page.tsx");
const COPY = path.join("src", "lib", "view", "ratings-copy.ts");
const CREDIT = path.join("src", "components", "live", "ClassicEloCredit.tsx");
const HOW_IT_WORKS = path.join("src", "app", "how-it-works", "method", "page.tsx");
const HOW_SHORT = path.join("src", "app", "how-it-works", "page.tsx");
const HOW_COPY = path.join("src", "lib", "view", "how-page.ts");

/** Text as a reader gets it: no comments or wrappers that only keep words on one line, entities decoded, line breaks and indents as one space. */
function readable(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*\/\/.*$/gm, " ")
    .replace(/<(Season|span) ?(?:className="whitespace-nowrap")?>([^<]*)<\/\1>/g, "$2")
    .replace(/&apos;|&#39;|&rsquo;|’/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/\{" "\}/g, " ")
    .replace(/\s+/g, " ");
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

/** The full method's section about the ratings, and nothing else of that page. */
function howItWorksSection(): string {
  const page = readFileSync(HOW_IT_WORKS, "utf8");
  const start = page.indexOf('<Section id="ratings">');
  expect(start).toBeGreaterThan(0);
  return page.slice(start, page.indexOf("</Section>", start));
}

const sources = [
  ...[...sourceFiles(PAGE_DIR), FRONT_PAGE, FRONT_COPY, FRONT_PARTS, ABOUT, HOW_SHORT, HOW_COPY, COPY, CREDIT, ...["RatingsTable", "RatingDots", "RatingRanges", "PastTeams"].map((name) => path.join("src", "components", "live", `${name}.tsx`))].map(
    (file) => ({ file, text: readable(readFileSync(file, "utf8")) }),
  ),
  { file: `${HOW_IT_WORKS} (ratings)`, text: readable(howItWorksSection()) },
];

/** Allowed only when negated within the 60 characters before it. */
const NEGATED_ONLY: Array<{ form: string; pattern: RegExp }> = [
  { form: "more accurate / beats / outperforms", pattern: /\b(?:beats?|outperforms?|more accurate|less accurate|better than|more reliable)\b/gi },
  { form: "odds from the rating", pattern: /\b(?:win probability|probability|odds|chances?) from (?:the |this |its |that )?(?:rating|Elo|number|scale|it)\b/gi },
  { form: "tested / validated / scored", pattern: /\b(?:rating|scale|number) (?:is|was|has been) (?:tested|validated|scored)\b/gi },
  { form: "an Elo system / an Elo rating", pattern: /\ban? Elo (?:system|rating)\b/gi },
  { form: "who would win", pattern: /\bwould (?:win|beat|have (?:won|beaten))\b/gi },
];
const NEGATION = /\b(?:not|no|never|nothing|nor|without|isn't|is not)\b/i;

/** Never allowed, negated or not. */
const BANNED: Array<{ form: string; pattern: RegExp }> = [
  { form: "548 Elo", pattern: /\b548(?:'s)? Elo\b/i },
  { form: "a gap as a win chance", pattern: /\b\d+ (?:Elo )?points? (?:is|means|equals) (?:a )?\d+(?:\.\d+)?%/i },
  { form: "the best team ever", pattern: /\b(?:greatest|all-time|of all time|best (?:\w+ )?ever)\b/i },
  { form: "a champion 548 predicted", pattern: /\b(?:predicted|foresaw|picked|called) (?:\w+ ){0,2}(?:champions?|titles?)\b/i },
  { form: "an exact or fitted 22", pattern: /\b(?:exactly|precisely) (?:22|\{ELO_PER_POINT\})|(?:22|\{ELO_PER_POINT\}) (?:was|is) fitted\b/i },
];

describe("ratings copy follows the claims ledger", () => {
  it("scans the pages, their components, their sentences and the How it works section", () => {
    expect(sources.map(({ file }) => file)).toEqual(expect.arrayContaining([path.join(PAGE_DIR, "page.tsx"), FRONT_COPY, COPY, CREDIT, `${HOW_IT_WORKS} (ratings)`]));
    expect(sources.every(({ text }) => text.length > 200)).toBe(true);
  });

  it.each(NEGATED_ONLY)("says \"$form\" only when negated", ({ pattern }) => {
    const hits: string[] = [];
    for (const { file, text } of sources) {
      for (const match of text.matchAll(pattern)) {
        const before = text.slice(Math.max(0, match.index - 60), match.index);
        if (!NEGATION.test(before)) hits.push(`${file}: …${before}${match[0]}`);
      }
    }
    expect(hits, `Overstating copy; see ${LEDGER}, "548 rating on the Elo scale"`).toEqual([]);
  });

  it.each(BANNED)("never says \"$form\"", ({ pattern }) => {
    expect(sources.filter(({ text }) => pattern.test(text)).map(({ file }) => file)).toEqual([]);
  });

  it("calls it the 548 rating everywhere on the site", () => {
    const hits = sourceFiles("src").filter((file) => /\b548(?:'s)? Elo\b/i.test(readable(readFileSync(file, "utf8"))));
    expect(hits).toEqual([]);
  });

  it("keeps the required disclosures beside the table", () => {
    const copy = sources.find(({ file }) => file === COPY)!.text;
    for (const phrase of [
      "The Elo scale is for display only: no forecast changes with it",
      "The rating is the model's estimate, not a measurement",
      "Full strength is a hypothetical for every team",
      "548 does not compute game odds from this number",
      "a game's forecast uses the rating in points per game, and also counts home court, rest and the injury report",
      "A team's next game can count other absences once its NBA injury report is filed",
      "When the published model changed, the line carries that change too.",
      "are not reliably ordered",
    ]) {
      expect(copy, phrase).toContain(phrase);
    }
    // The sentences reach the page, not only the module.
    const page = sources.find(({ file }) => file === path.join(PAGE_DIR, "page.tsx"))!.text;
    expect(page).toContain("ratingsNotes(");
    expect(page).toContain("{closeNote(view)}");
    expect(page).toContain("{RATING_NOTE.text}");
    expect(page).toContain("seasonNote({ since: view.spark?.since ?? null, change7Since: view.change7Since })");
  });

  it("keeps the short form of them on the front page and on About", () => {
    const text = (name: string) => sources.find(({ file }) => file === name)!.text;
    for (const phrase of [
      "A rating is the model's estimate, not a measurement, and full strength is a hypothetical.",
      "Now takes off current absences; a team's next game can count others.",
      "The scale is for reading: game odds are not computed from it.",
      "are not reliably ordered",
      "The published model changed on",
      "No skill is claimed for title odds.",
      "The sum is in points a game.",
    ]) {
      expect(text(FRONT_COPY), phrase).toContain(phrase);
    }
    // The sentences reach the page, not only the module.
    for (const use of ["{frontNote(view, generatedAt)}", "{movesNote(", "{titleNote(", "{copy.units}"]) expect(text(FRONT_PARTS), use).toContain(use);
    expect(text(FRONT_PAGE)).toContain("<FrontRatings view={ratings}");
    for (const phrase of ["the model's estimate of how good it is at full strength, which is a hypothetical for every team", "The Elo scale is for display only, and game odds are not computed from it.", "are not reliably ordered"]) {
      expect(text(ABOUT), phrase).toContain(phrase);
    }
  });

  it("says beside the sum of How it works that it is in points, and on what scale the ratings are", () => {
    const text = (name: string) => sources.find(({ file }) => file === name)!.text;
    expect(text(HOW_COPY)).toContain("The sum is in points; ${ELO_PER_POINT} rating points make one.");
    expect(text(HOW_SHORT)).toContain("{sumNote(day.etDate)}");
  });

  it("keeps the required disclosures beside the past teams", () => {
    const text = (name: string) => sources.find(({ file }) => file === name)!.text;
    for (const phrase of [
      "rated afterwards by 548's method at the end of their regular season",
      "is the average team of that season, so a rating says how far a team stood above the league it played in, not who would win across years",
      "Not published at the time.",
      "These come from the method behind today's ratings",
      "points of each other are not reliably ordered",
    ]) {
      expect(text(COPY), phrase).toContain(phrase);
    }
    // The sentences reach the page, not only the module.
    const page = text(path.join(PAGE_DIR, "page.tsx"));
    expect(page).toContain("pastIntro(past)");
    expect(page).toContain("<PastTeams view={past} />");
    expect(text(path.join("src", "components", "live", "PastTeams.tsx"))).toContain("pastNotes(view).map(");
    for (const phrase of [
      "worked out afterwards by the same method",
      "not who would win across years",
      "548 has no box scores for playoff games before 2020-21, nor for Chicago's and New Orleans's games from 2012-13 to 2017-18, so those count at their final score",
      "No forecast uses any of this.",
    ]) {
      expect(sources.at(-1)!.text, phrase).toContain(phrase);
    }
  });

  it("credits FiveThirtyEight and says what Classic Elo is not, wherever it is shown or explained", () => {
    const credit = sources.find(({ file }) => file === CREDIT)!.text;
    for (const phrase of [
      "The formula and the 2014-15 starting ratings are FiveThirtyEight's",
      "href={CLASSIC_SOURCE.page}",
      "href={CLASSIC_SOURCE.licenceUrl}",
      "{CLASSIC_SOURCE.licence}",
      "548 has continued them with its own stored results",
      "FiveThirtyEight is not involved with 548",
    ]) {
      expect(credit, phrase).toContain(phrase);
    }
    expect(CLASSIC_SOURCE).toMatchObject({ licence: "CC BY 4.0", licenceUrl: "https://creativecommons.org/licenses/by/4.0/" });

    const copy = sources.find(({ file }) => file === COPY)!.text;
    expect(copy).toContain("it is not a 548 forecast: it is not sealed or scored here");
    expect(copy).toContain("It does not know who played");
    const page = sources.find(({ file }) => file === path.join(PAGE_DIR, "page.tsx"))!.text;
    expect(page).toContain("{CLASSIC_NOTE.text} <ClassicEloCredit />");
    const section = sources.at(-1)!.text;
    for (const phrase of ["For comparison", "it is not sealed or scored on this site", "548 makes no claim about which of these two ratings is more accurate", "<ClassicEloCredit />"]) {
      expect(section, phrase).toContain(phrase);
    }
  });

  it("explains the scale on How it works", () => {
    const section = sources.at(-1)!.text;
    for (const phrase of ["Nothing new is estimated.", "for display only: no forecast, seal or record changes with it", "about {ELO_PER_POINT} Elo points", "It is not an Elo system", "548 does not compute game odds from it"]) {
      expect(section, phrase).toContain(phrase);
    }
  });

  it("catches an overstatement, so a regression fails", () => {
    const text =
      "The 548 Elo is an Elo rating that beats FiveThirtyEight: 100 points is 64%, so read the odds from the rating. " +
      "The greatest team would beat any other, and 548 predicted its title.";
    for (const { pattern } of NEGATED_ONLY.filter(({ form }) => !form.startsWith("tested"))) {
      expect([...text.matchAll(pattern)].some((match) => !NEGATION.test(text.slice(0, match.index)))).toBe(true);
    }
    expect(BANNED.filter(({ pattern }) => pattern.test(text))).toHaveLength(4);
  });

  it("the ledger has the three sections", () => {
    const ledger = readFileSync(LEDGER, "utf8");
    for (const section of ["548 rating on the Elo scale", "Past teams", "Classic Elo"]) expect(ledger).toContain(`## ${section} (display only)`);
  });
});
