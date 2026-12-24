import { SiteLink } from "@/components/layout/SiteLink";
import { Note } from "@/components/ui/Note";
import { SectionHead } from "@/components/ui/SectionHead";
import { SmallMatchup } from "@/components/ui/SmallMatchup";
import type { SeriesForecast } from "@/lib/season/types";
import { seriesCall, seriesRounds } from "@/lib/view/odds-series";
import { teamDisplay } from "@/lib/view/teams";

function Series({ series }: { series: SeriesForecast }) {
  const { winner, favorite, percent } = seriesCall(series);
  const side = (teamId: string, wins: number) => ({ teamId, score: wins, lost: winner !== null && winner !== teamId });
  return (
    <li>
      <SmallMatchup
        kind="projected"
        away={side(series.homeCourtId, series.homeCourtWins)}
        home={side(series.otherId, series.otherWins)}
        {...(winner === null ? { code: teamDisplay(favorite).code, percent } : { none: `${teamDisplay(winner).code} won` })}
      />
    </li>
  );
}

/** Every playoff series from its score, the round being played first. The team listed first has home court. */
export function SeriesOdds({ series }: { series: SeriesForecast[] }) {
  return (
    <section aria-labelledby="series-title" className="v-sec">
      <SectionHead id="series-title" title="Series odds" note="Chance to win each series from its score" />
      {seriesRounds(series).map(({ label, rows }) => (
        <div key={label} className="od-round">
          <h3>{label}</h3>
          <ul>
            {rows.map((row) => (
              <Series key={row.id} series={row} />
            ))}
          </ul>
        </div>
      ))}
      <Note>
        Games won, home court listed first. A dashed number is a projection: it moves with every game and is never scored.{" "}
        <SiteLink href="/how-it-works/method#season-odds">How the season is simulated</SiteLink>.
      </Note>
    </section>
  );
}
