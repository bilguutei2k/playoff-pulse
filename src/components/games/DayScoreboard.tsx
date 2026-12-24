"use client";

import { useGameMoment } from "@/components/charts/GameMoment";
import { Matchup, type MatchupSide } from "@/components/ui/Matchup";
import { Tile } from "@/components/ui/Tile";
import type { LeadBoard, LeadSide } from "@/lib/view/day-wall";

/**
 * The lead game's scoreboard. Inside a GameMomentProvider: point at the chart below and it shows
 * the score, the clock and the estimate of that moment; let go and it is the game again.
 */
export function DayScoreboard({ board, colors }: { board: LeadBoard; colors: [string, string] }) {
  const moment = useGameMoment();
  const side = (at: LeadSide, color: string, score?: number, chance?: number): MatchupSide => ({
    teamId: at.teamId,
    record: at.record,
    value: score ?? at.value,
    chance: chance ?? at.chance,
    color,
    lost: at.lost && !moment,
  });
  const homeAhead = moment !== null && moment.homePercent >= moment.awayPercent;
  const { seal } = board;
  return (
    <Matchup
      kind={moment ? "live" : board.kind}
      away={side(board.away, colors[0], moment?.away, moment?.awayPercent)}
      home={side(board.home, colors[1], moment?.home, moment?.homePercent)}
      percent={moment ? Math.max(moment.awayPercent, moment.homePercent) : board.percent}
      code={moment ? (homeAhead ? board.codes.home : board.codes.away) : board.code}
      caption={moment ? "live estimate" : board.caption}
      headline={moment ? moment.clock : board.headline}
      sub={
        seal ? (
          <>
            <span className="v-wide">{seal.words}</span>
            <span className="v-narrow">{seal.short}</span>
            <Tile kind={seal.kind} code={seal.code} percent={seal.percent} />
          </>
        ) : (
          board.sub
        )
      }
      still={moment !== null}
    />
  );
}
