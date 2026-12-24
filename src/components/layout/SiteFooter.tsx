import { Mark548 } from "@/components/brand/Mark548";
import { BackToTop } from "@/components/layout/BackToTop";
import { SiteLink } from "@/components/layout/SiteLink";
import { getLiveState } from "@/lib/live-data/published";
import { LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { referenceVersionsOf } from "@/lib/season/params-v2m-publish";
import { currentPolicyRevision } from "@/lib/season/policy-revisions";
import { ISSUES_URL, LEDGER_URL } from "@/lib/view/site-links";


/** The full method, every rule and constant, behind the plain page at /how-it-works. */
export const METHOD_HREF = "/how-it-works/method";

/**
 * The footer's live routes: the masthead's pages in its order (tests/site-footer.test.ts), then
 * the ones only the footer links. With ARCHIVE_LINKS and NAV_ITEMS, these are the routes the
 * watchdog probes (tests/live-watchdog.test.ts); scripts/verify/route-smoke.mjs reads both
 * lists from this file's text, so they stay written out here.
 */
export const FORECAST_LINKS = [
  { href: "/rankings", label: "Rankings" },
  { href: "/games", label: "Games" },
  { href: "/odds", label: "Odds" },
  { href: "/teams", label: "Standings" },
  { href: "/players", label: "Players" },
  { href: "/injuries", label: "Injuries" },
  { href: "/record", label: "Record" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/top-20", label: "Top 20" },
  { href: "/about", label: "About" },
  { href: "/how-it-works/method", label: "Full method" },
];

/** The footer's links to the frozen 2026 archive. */
export const ARCHIVE_LINKS = [
  { href: "/retrospective", label: "Retrospective" },
  { href: "/snapshot", label: "Final 2026 snapshot" },
  { href: "/evidence", label: "Evidence" },
  { href: "/methodology", label: "2026 methodology" },
  { href: "/lab", label: "Scenario lab" },
];

/** Not in the masthead: the quiet row under the notes. */
const QUIET = ["/top-20", "/about", METHOD_HREF];

/** What each live model is, in a reader's words; any other version shows as it is. */
const MODEL_WORDS: Record<string, string> = {
  [V2M_MODEL_VERSION]: "team ratings plus injuries, with a new rule for expected minutes",
  [LIVE_MODEL_VERSION]: "team ratings plus injuries",
  [REFERENCE_MODEL_VERSION]: "team ratings only",
};

function Version({ version }: { version: string }) {
  return (
    <>
      <span className="foot-version">{version}</span>
      {MODEL_WORDS[version] ? ` (${MODEL_WORDS[version]})` : null}
    </>
  );
}

/**
 * The footer: the mark, the pages, "Back to top"; the notices and sources; the published model
 * with its policy revision; then one quiet row with everything the masthead leaves out.
 * Styles: chrome.css (.foot-*).
 */
export async function SiteFooter() {
  const liveState = await getLiveState();
  const version = liveState.modelVersion;
  const revision = currentPolicyRevision(version, liveState.generatedAt);
  const references = referenceVersionsOf(liveState);
  return (
    <footer className="foot">
      <div className="pp-container foot-in">
        <SiteLink href="/" className="foot-mark" aria-label="548, home">
          <Mark548 height={28} />
        </SiteLink>
        <nav aria-label="Pages" className="foot-pages">
          {FORECAST_LINKS.filter(({ href }) => !QUIET.includes(href)).map(({ href, label }) => (
            <SiteLink key={href} href={href}>
              {label}
            </SiteLink>
          ))}
        </nav>
        <BackToTop />
        <div className="foot-notes">
          <p>
            <b>Not affiliated with or endorsed by the NBA or its teams. Not betting advice.</b> Team names and logos are their
            trademarks. Scores ESPN. Injuries NBA report, read unofficially. Market DraftKings via ESPN, vig removed.
          </p>
          <p>
            Forecasts by model <Version version={version} />
            {revision !== null ? (
              <>
                , <SiteLink href={`${METHOD_HREF}#policy-revisions`}>policy revision {revision}</SiteLink>
              </>
            ) : null}
            .
            {references.length === 0 ? null : (
              <>
                {" "}
                {references.map((reference, index) => (
                  <span key={reference}>
                    {index === 0 ? null : index === references.length - 1 ? " and " : ", "}
                    <Version version={reference} />
                  </span>
                ))}{" "}
                {references.length > 1 ? "keep sealing beside it as references." : "keeps sealing beside it as a reference."}
              </>
            )}
          </p>
          <nav aria-label="More of 548" className="foot-more">
            {FORECAST_LINKS.filter(({ href }) => QUIET.includes(href)).map(({ href, label }) => (
              <SiteLink key={href} href={href}>
                {label}
              </SiteLink>
            ))}
            <a href={LEDGER_URL}>Public ledger of every forecast</a>
            <a href={ISSUES_URL}>Report an error</a>
          </nav>
          <nav aria-label="2026 archive" className="foot-more">
            <span>2026 archive</span>
            {ARCHIVE_LINKS.map(({ href, label }) => (
              <SiteLink key={href} href={href}>
                {label}
              </SiteLink>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
