import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { Tile } from "@/components/ui/Tile";
import type { GameLineView } from "@/lib/view/team-season";
import { gameHref } from "@/lib/view/routes";
import { teamDisplay } from "@/lib/view/teams";

const KIND_WORDS = { sealed: "548 before tip: ", live: "live estimate: ", projected: "projection: " };

/** The names too long for a phone's row, as they are said. */
const BRIEF: Partial<Record<string, string>> = { "Trail Blazers": "Blazers", Timberwolves: "Wolves" };

/** One game of a team as a row that leads to it: day, opponent, result or tip, and 548's number for the favorite. */
export function GameLine({ line }: { line: GameLineView }) {
  const opponent = teamDisplay(line.opponentId);
  const brief = BRIEF[opponent.shortName];
  return (
    <SiteLink href={gameHref(line.gameId)} className="v-go te-line" data-is={line.state}>
      <span className="v-gray">{line.day}</span>
      <span className="v-gray">{line.home ? "vs" : "at"}</span>
      <span className="te-line-team">
        <TeamLogo teamId={line.opponentId} size={30} />
        <span className="te-line-names">
          <b>
            <span>{opponent.shortName}</span>
            {brief ? (
              <span aria-hidden className="te-line-brief">
                {brief}
              </span>
            ) : null}
            <span aria-hidden className="te-line-code">
              {opponent.code}
            </span>
          </b>
          {line.note ? <span className="te-line-note">{line.note}</span> : null}
        </span>
      </span>
      <span className="te-line-text">
        {/* A live game's clock and score may stand on two lines, each whole. */}
        {line.state === "live" ? line.text.split(/(?<=,) /).map((part, index) => <span key={index}>{`${index ? " " : ""}${part}`}</span>) : line.text}
        {line.seal.map((note) => (
          <span key={note} className="te-line-note">
            {note}
          </span>
        ))}
      </span>
      {line.number ? (
        <span className="te-line-tile">
          <Tile kind={line.number.kind} code={line.number.code} percent={line.number.percent} label={`, ${KIND_WORDS[line.number.kind]}${line.number.code} ${line.number.percent}%`} />
        </span>
      ) : (
        <span className="te-line-none">{line.none}</span>
      )}
    </SiteLink>
  );
}
