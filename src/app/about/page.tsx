import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { ELO_AVERAGE, ELO_PER_POINT } from "@/lib/elo/scale";
import { PageTitle } from "@/components/ui/PageTitle";
import { getLiveState } from "@/lib/live-data/published";
import { pairGap } from "@/lib/view/ratings";
import { ISSUES_URL, LEDGER_URL } from "@/lib/view/site-links";

// Every statement here follows AGENTS.md and docs/claims-ledger.md (the live section and the
// 548 rating's): no performance figures, no claim of official data, no affiliation, no betting
// framing.


const DESCRIPTION =
  "What 548 is: a rating for each of the 30 NBA teams, and the forecasts made from those ratings for every game, the playoffs and the title. Where the data comes from, and what 548 does not claim.";

export const metadata: Metadata = {
  title: "About",
  description: DESCRIPTION,
  // No openGraph block: one here would replace the layout's, and the share image with it.
  alternates: { canonical: "/about" },
};

/** One section: a rule, the heading in its own column from 1024 px, then the text. */
function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="hw-about">
      <h2 id={id}>{title}</h2>
      <div className="hw-prose v-prose">{children}</div>
    </section>
  );
}

export default async function AboutPage() {
  const liveState = await getLiveState();
  const gap = pairGap(liveState);
  return (
    <main className="pp-container">
      <PageStamp generatedAt={liveState.generatedAt} />
      <PageTitle title="About" note="NBA team ratings, and the forecasts made from them." />
      <p className="hw-about-lead">
        548 rates all 30 NBA teams and updates the ratings as games finish. It uses them, with home court, rest and the
        injury report, to forecast every game, the playoff race and the title. It runs automatically and keeps a public
        record of its game forecasts.
      </p>

      <Block id="rating-title" title="The rating">
        <p>
          Each team has one number, the{" "}
          <SiteLink href="/rankings">548 rating</SiteLink>
          : the model&apos;s estimate of how good it is at full strength, which is a hypothetical for every team.{" "}
          {ELO_AVERAGE} is an average team, and {ELO_PER_POINT} points is one point per game. Beside it is Now, the same
          rating with the points 548 counts for players currently out taken off.
        </p>
        <p>
          The Elo scale is for display only, and game odds are not computed from it.
          {gap === null ? null : ` Teams within about ${gap} points of each other are not reliably ordered.`}
        </p>
      </Block>

      <Block id="forecasts-title" title="The forecasts">
        <p>
          Every{" "}
          <SiteLink href="/games">game</SiteLink>{" "}
          gets a chance of each team winning, built from the two ratings in points per game, home court, rest and the
          players on the NBA injury report. The same ratings simulate the rest of the season for every team&apos;s{" "}
          <SiteLink href="/odds">playoff and title odds</SiteLink>
          . During a game, a live estimate follows the score and the clock.
        </p>
      </Block>

      <Block id="sealed-title" title="Sealed, then scored">
        <p>
          548 aims to seal each game twice: in the morning, and again in the hour before tip. The{" "}
          <SiteLink href="/record">record</SiteLink>{" "}
          scores the final seal when there is one, otherwise the reissued or original morning seal. A game that tips
          without a seal is counted as missed, and the record shows it.
        </p>
        <p>
          Seals are never edited or backfilled. Every sealed forecast is written to an append-only{" "}
          <a href={LEDGER_URL}>ledger on GitHub</a>
          . Early in the season the sample is small, and the record says so.
        </p>
      </Block>

      <Block id="data-title" title="Where the data comes from">
        <p>
          Scores, schedules and box scores come from ESPN&apos;s public feeds. Injury statuses come from the NBA&apos;s
          public injury report. The DraftKings line, via ESPN, appears beside some games as a market reference only;
          it never feeds the forecast.
        </p>
        <p>
          548 reads these sources unofficially, without any arrangement with their owners. It is not affiliated with
          or endorsed by the NBA or its teams; team names and logos are their trademarks.
        </p>
      </Block>

      <Block id="not-title" title="What it is not">
        <p>
          548 is not betting advice, and it does not make picks. Its numbers are a model&apos;s estimates with known
          limits: it does not foresee injuries that have not happened, how minutes shift between teammates, or
          matchups.{" "}
          <SiteLink href="/how-it-works">How it works</SiteLink>{" "}
          explains the model, what it leaves out and its known issues.
        </p>
        <p>
          548 has been live since November 2026. Before that it forecast the 2026 playoffs from hand-entered data.
          That work is kept as a frozen{" "}
          <SiteLink href="/retrospective">2026 archive</SiteLink>
          .
        </p>
      </Block>

      <Block id="contact-title" title="Contact">
        <p>
          Found a mistake, or a number that looks wrong?{" "}
          <a href={ISSUES_URL}>Open an issue on GitHub</a>
          . The code and the full forecast ledger are public there too.
        </p>
      </Block>
    </main>
  );
}
