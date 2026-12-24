import { ChartPointer } from "@/components/teams/ChartPointer";
import type { SeasonPicture } from "@/lib/view/team-season";

/**
 * A regular season as bars, one a game: up a win, down a loss, as tall as the margin. Ink is
 * played (a loss is hollow); the team's color is 548's expected margin for the games to come.
 * Point at a bar for the game in words; the schedule below the page's drawn parts has them all
 * as rows with links.
 */
export function SeasonGames({ picture, color }: { picture: SeasonPicture; color: string }) {
  const { bars, best, worst, months, counts } = picture;
  const ends = [best && { ...best, up: true }, worst && { ...worst, up: false }].filter((end) => end !== null);
  return (
    <div className="te-season" role="group" aria-label="The season's games, margin by margin" style={{ "--te-forecast": color } as React.CSSProperties}>
      <div className="te-bars">
        <div aria-hidden className="te-cols">
          {bars.map((bar) => (
            <i key={bar.gameId} data-is={bar.state} data-down={bar.up ? undefined : ""} style={{ "--m": bar.size } as React.CSSProperties} />
          ))}
        </div>
        {ends.map((end) => (
          <span
            key={end.text}
            className="te-end"
            data-down={end.up ? undefined : ""}
            style={{ "--x": `${(end.at * 100).toFixed(2)}%`, "--m": end.clear.narrow, "--m-wide": end.clear.wide } as React.CSSProperties}
          >
            <b>{end.text}</b> <span className="v-gray">{end.against}</span>
          </span>
        ))}
        <ChartPointer label="Game" texts={bars.map((bar) => bar.text)} bars rest={Math.max(0, counts.played - 1)} near={0.14} />
      </div>
      <div aria-hidden className="te-months">
        {months.map((month) =>
          month.room === "never" ? null : (
            <span key={`${month.name}-${month.at}`} data-room={month.room} style={{ "--x": `${(month.at * 100).toFixed(2)}%` } as React.CSSProperties}>
              {month.name}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
