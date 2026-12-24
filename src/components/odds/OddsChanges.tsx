import { SiteLink } from "@/components/layout/SiteLink";
import { MoveBar } from "@/components/charts/SmallBars";
import { TeamLink } from "@/components/live/TeamLink";
import { Note } from "@/components/ui/Note";
import { SectionHead } from "@/components/ui/SectionHead";
import type { TitleOddsChange } from "@/lib/season/history";
import { formatShortDay } from "@/lib/utils/dates";
import { formatChance, formatPointChange } from "@/lib/utils/format";
import { moveScale } from "@/lib/view/charts/bars";
import { moveResult, type OddsMoves } from "@/lib/view/odds-moves";
import { teamColor, teamHref } from "@/lib/view/teams";

/** "Dec 20" that never breaks over two lines. */
const oneWord = (etDate: string) => formatShortDay(etDate).replace(/ /g, "\u00a0");

/**
 * The biggest moves in playoff odds across one slate, up from the middle line and down from it,
 * each beside the team's game: the slate being played once it has a final, the one before it
 * until then, so a morning reader sees what last night did.
 */
export function PlayoffMoves({ moves: { from, to, kind, rises, falls } }: { moves: OddsMoves }) {
  const list = [...rises, ...[...falls].reverse()];
  const scale = moveScale(list.map((move) => move.change));
  const day = kind === "day";
  return (
    <section aria-labelledby="moves-title" className="od-moves">
      <SectionHead
        id="moves-title"
        title={day ? `Biggest moves on ${oneWord(to)}` : `Biggest moves since ${oneWord(from)}`}
        note="Chance to make the playoffs"
      />
      <ul>
        {list.map((move) => (
          <li key={move.teamId}>
            <SiteLink href={teamHref(move.teamId)} className="v-go od-move">
              <TeamLink teamId={move.teamId} logo={26} strong link={false} />
              <span className="od-move-why">
                {/* The score is a word of its own: it goes first where the line has no room. */}
                {moveResult(move.game)
                  .split(/ (?=\d+–\d+$)/)
                  .map((part, index) => (index ? <span key={index} className="od-move-score">{` ${part}`}</span> : part))}
              </span>
              <span className="od-move-bar">
                <MoveBar change={move.change} scale={scale} color={teamColor(move.teamId)} />
              </span>
              <b className="v-fig">{formatChance(move.now)}</b>
            </SiteLink>
          </li>
        ))}
      </ul>
      <Note>
        {day
          ? `From the last forecast of ${formatShortDay(from)} to the last of ${formatShortDay(to)}, in points, up to three teams each way and none under a point. No game has finished since, so these are the latest full day's moves; the table above has the odds now.`
          : `From the last forecast of ${formatShortDay(from)}, which counted that day's games, to now, in points, up to three teams each way and none under a point.`}{" "}
        A result is the team&apos;s game in that time, set beside the move, not named as its cause.
      </Note>
    </section>
  );
}

/** The likeliest champions with the change since the last day the odds moved, in points. */
export function TitleChange({ leaders, change }: { leaders: ReadonlyArray<{ teamId: string; champion: number }>; change: TitleOddsChange | null }) {
  const most = Math.max(0.0001, leaders[0]?.champion ?? 0);
  return (
    <section aria-labelledby="title-race">
      <SectionHead id="title-race" title="Title race" note={change ? `Change since ${formatShortDay(change.since)}, in points` : undefined} />
      <table className="v-table od-race">
        <caption className="sr-only">
          {`Chance to win the title, the ${leaders.length} likeliest teams${change ? `, and the change since ${formatShortDay(change.since)} in percentage points` : ""}`}
        </caption>
        <colgroup>
          <col />
          <col />
          <col />
          {change ? <col /> : null}
        </colgroup>
        <thead className="sr-only">
          <tr>
            <th scope="col">Team</th>
            <th scope="col">Bar</th>
            <th scope="col">Title</th>
            {change ? <th scope="col">Change</th> : null}
          </tr>
        </thead>
        <tbody>
          {leaders.map(({ teamId, champion }) => {
            const moved = change?.change[teamId];
            return (
              <tr key={teamId}>
                <th scope="row">
                  <TeamLink teamId={teamId} logo={26} strong />
                </th>
                <td aria-hidden>
                  <span className="od-race-bar" style={{ width: `${Math.max(0.5, (100 * champion) / most)}%`, background: teamColor(teamId) }} />
                </td>
                <td>
                  <b className="v-fig">{formatChance(champion)}</b>
                </td>
                {change ? <td className="v-gray">{moved === undefined ? "–" : formatPointChange(moved)}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
      <Note>No skill is claimed for title odds.</Note>
    </section>
  );
}
