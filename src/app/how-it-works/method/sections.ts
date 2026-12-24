/** The full method's address. The footer has its own copy (SiteFooter.tsx), held equal by tests/how-page.test.ts. */
export const METHOD_HREF = "/how-it-works/method";

// In page order: the rating, the forecasts made from it, how they are checked and where they
// fall short, then the reference sections. Other pages link to these ids.
export const SECTIONS = [
  { id: "ratings", title: "The 548 rating" },
  { id: "game-forecasts", title: "From rating to game forecast" },
  { id: "injuries", title: "Injuries" },
  { id: "season-odds", title: "Season, playoff and title odds" },
  { id: "in-game", title: "In-game estimates" },
  { id: "track-record", title: "Sealing and the track record" },
  { id: "testing", title: "How it tested" },
  { id: "shortfalls", title: "Where it fell short" },
  { id: "limits", title: "What it does not do" },
  { id: "known-issues", title: "Known issues" },
  { id: "market", title: "The market reference" },
  { id: "minutes", title: "Expected minutes: what changed" },
  { id: "policy-revisions", title: "Policy revisions" },
  { id: "roster-state", title: "In testing: roster-state models v4 and v5" },
  { id: "minutes-in-testing", title: "In testing: expected minutes" },
  { id: "score", title: "The 548 score" },
  { id: "glossary", title: "Glossary" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** Every fragment a link into the method can carry: the sections, and the glossary's older name. */
export const METHOD_ANCHORS: readonly string[] = [...SECTIONS.map(({ id }) => id), "terms"];
