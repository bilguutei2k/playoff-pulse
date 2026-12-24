import { SiteLink } from "@/components/layout/SiteLink";
import { PlayerLink } from "@/components/live/PlayerLink";
import { TeamLink } from "@/components/live/TeamLink";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { outPoints } from "@/lib/view/bracket";
import { cardOutStatusWord } from "@/lib/view/card-out";
import type { DayDefinition } from "@/lib/view/day-copy";
import type { DetailRow, DetailSide } from "@/lib/view/day-wall";
import { gameHref } from "@/lib/view/routes";
import { teamDisplay } from "@/lib/view/teams";

/** Who a side is without: its points of margin, the largest names, then how many more. */
function Out({ side }: { side: DetailSide }) {
  const { names } = side;
  if (side.out === null) return null;
  return (
    <>
      {side.out === 0 ? <span className="v-gray">0</span> : <b className="v-num">{outPoints(side.out)}</b>}
      {names ? (
        <span>
          {names.names.map((player, index) => (
            <span key={`${player.athleteId ?? player.name}-${index}`}>
              {index > 0 ? ", " : " "}
              <PlayerLink athleteId={player.athleteId} name={player.name} fullName={player.fullName} />
              {player.status ? (
                <>
                  {" "}
                  <abbr title={cardOutStatusWord(player.status)}>{player.status}</abbr>
                </>
              ) : null}
            </span>
          ))}
          {names.more > 0 ? <span className="v-gray"> +{names.more}</span> : null}
        </span>
      ) : null}
      {side.unfiled ? <span className="v-gray"> · not filed</span> : null}
    </>
  );
}

const percent = (value: number | null) => (value === null ? "" : `${value}%`);

function Side({ row, at, market, out }: { row: DetailRow; at: "away" | "home"; market: boolean; out: boolean }) {
  const side = row[at];
  const other = row[at === "away" ? "home" : "away"];
  const favored = side.percent !== null && other.percent !== null && side.percent > other.percent;
  return (
    <div className="gs-log-side" data-lost={side.lost ? "" : undefined}>
      <TeamLink teamId={side.teamId} strong logo={22} className="gs-log-team" />
      <span className="gs-log-score v-num">{side.score}</span>
      <span className="gs-log-548 v-num" data-favored={favored ? "" : undefined}>
        {side.percent === null ? null : <span className="sr-only">548 </span>}
        {percent(side.percent)}
      </span>
      {market ? (
        <span className="gs-log-market v-num">
          {side.market === null ? null : <span className="sr-only">Market </span>}
          {percent(side.market)}
        </span>
      ) : null}
      {out && side.out !== null ? (
        <span className="gs-log-out">
          <span className="gs-log-code">Out </span>
          <Out side={side} />
        </span>
      ) : null}
    </div>
  );
}

/**
 * Game by game: what the tiles leave out. When and where, each side's number, the market's beside
 * finals, who each number counts as missing, and which seal it is. Two lines a game.
 */
export function GameByGame({ rows, note }: { rows: readonly DetailRow[]; note: string | null }) {
  const market = rows.some((row) => row.away.market !== null);
  const out = rows.some((row) => row.away.out !== null || row.home.out !== null);
  const numbers = rows.some((row) => row.home.percent !== null);
  return (
    <section aria-labelledby="game-by-game" className="v-sec">
      <SectionHead id="game-by-game" title="Game by game" note={note ?? undefined} />
      <div className="gs-log" data-market={market ? "" : undefined} data-out={out ? "" : undefined}>
        <div className="gs-log-head" aria-hidden>
          <span className="gs-log-when" />
          <span className="gs-log-side">
            <span className="gs-log-team" />
            <span className="gs-log-score" />
            <span className="gs-log-548">{numbers ? "548" : null}</span>
            {market ? <span className="gs-log-market">Market</span> : null}
            {out ? <span className="gs-log-out">Out, in points of margin</span> : null}
          </span>
          <span className="gs-log-seal" />
        </div>
        <ul>
          {rows.map((row) => (
            <li key={row.id} className="gs-log-row">
              <div className="gs-log-when">
                <SiteLink
                  href={gameHref(row.id)}
                  className="gs-log-link"
                  aria-label={`${teamDisplay(row.away.teamId).shortName} at ${teamDisplay(row.home.teamId).shortName}, ${row.status}: game details`}
                >
                  {row.status}
                </SiteLink>
                {row.when ? <span className="v-gray"> {row.when}</span> : null}
                {row.where ? <span className="gs-log-line v-gray">{row.where}</span> : null}
                {row.series ? <span className="gs-log-line v-gray">{row.series}</span> : null}
              </div>
              <div className="gs-log-sides">
                {/* Each game's own column heads, below 1024px, where the list's one row of them would be long gone. */}
                {row.home.percent === null ? null : (
                  <div className="gs-log-side gs-log-cols" aria-hidden>
                    <span className="gs-log-548">548</span>
                    {row.home.market === null ? null : <span className="gs-log-market">Market</span>}
                  </div>
                )}
                <Side row={row} at="away" market={market} out={out} />
                <Side row={row} at="home" market={market} out={out} />
              </div>
              <div className="gs-log-seal">
                <span>{row.number}</span>
                {row.notes.map((line) => (
                  <span key={line} className="gs-log-line">
                    {line}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The marks of this page in words, for the ones it uses. */
export function HowToRead({ items, columns = false }: { items: readonly DayDefinition[]; columns?: boolean }) {
  return (
    <section aria-labelledby="how-to-read" className={columns ? "v-sec" : undefined}>
      <SectionHead id="how-to-read" title="How to read these games" right={<TextLink href="/how-it-works">How it works</TextLink>} />
      <dl className="gs-defs" data-columns={columns ? "" : undefined}>
        {items.map(({ term, text }) => (
          <div key={term}>
            <dt>{term}.</dt> <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
