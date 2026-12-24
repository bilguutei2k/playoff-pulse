import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { StripScroller } from "@/components/ui/StripScroller";
import type { StripSide, StripView } from "@/lib/view/score-strip";

function Side({ side }: { side: StripSide }) {
  return (
    <span
      className="strip-side"
      data-lost={side.lost ? "" : undefined}
      data-bold={side.score !== null && !side.lost ? "" : undefined}
    >
      <span className="strip-logo">
        <TeamLogo teamId={side.teamId} size={20} />
      </span>
      <span>{side.code}</span>
      {side.score === null ? null : <span className="strip-score">{side.score}</span>}
    </span>
  );
}

/**
 * ScoreStrip: a day's games under the masthead, two teams with their scores, then the period
 * while a game is live or its tip time before one. Each is a link to its game; the game a page
 * is about is marked. It scrolls sideways whenever it does not fit. Pages use <Ticker />
 * (src/components/live/Ticker.tsx), which loads the day and renders this.
 *
 * On phones it shows only with `phone` (the game page): elsewhere the page's own title comes
 * first there, as drawn.
 */
export function ScoreStrip({ strip, phone = false }: { strip: StripView; phone?: boolean }) {
  return (
    <nav aria-label={strip.label} className={phone ? "strip" : "strip strip-not-phone"}>
      <div className="strip-in">
        <StripScroller className={strip.games.length < 8 ? "strip-scores strip-few" : "strip-scores"}>
          {strip.day ? (
            <li className="strip-day">
              <b>{strip.day.weekday}</b>
              <span>{strip.day.date}</span>
            </li>
          ) : null}
          {strip.games.map((game) => (
            <li key={game.id}>
              <SiteLink href={game.href} className="strip-game" aria-current={game.current ? "page" : undefined} aria-label={game.say}>
                <Side side={game.away} />
                <Side side={game.home} />
                {game.clock ? <b className="strip-clock">{game.clock}</b> : null}
                {game.tip ? (
                  <span className="strip-tip">
                    {game.tip.time}
                    <br />
                    <span className="v-gray">{game.tip.zone}</span>
                  </span>
                ) : null}
              </SiteLink>
            </li>
          ))}
        </StripScroller>
      </div>
    </nav>
  );
}
