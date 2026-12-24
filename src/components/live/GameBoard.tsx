"use client";

/**
 * GameBoard: the game page's scoreboard, a Matchup that follows the chart below it. While the
 * reader points at a moment of the game it shows that moment's score, clock and chance, and
 * calls the number the live estimate; let go and it shows the game again. It reads the shared
 * moment, so it stands inside the same GameMomentProvider as the chart.
 *
 *   <GameBoard board={gameBoard({ game, records, pair, todayEtDate, nowIso })} />
 *
 * Every word comes from src/lib/view/game-board.ts.
 */
import { useGameMoment } from "@/components/charts/GameMoment";
import { SiteLink } from "@/components/layout/SiteLink";
import { Matchup, type MatchupSide } from "@/components/ui/Matchup";
import { Tile } from "@/components/ui/Tile";
import { boardAt, type Board, type BoardSide } from "@/lib/view/game-board";

const side = ({ teamId, record, score, chance, color, lost }: BoardSide): MatchupSide => ({ teamId, record, value: score, chance, color, lost });

function Sub({ board: { day, sub, before } }: { board: Board }) {
  if (before) {
    const { code, percent } = before;
    return (
      <>
        <span className="ga-sub-long">{sub}</span>
        <span className="ga-sub-short">Sealed</span>
        <Tile kind="sealed" code={code === "Even" ? undefined : code} percent={percent} />
      </>
    );
  }
  return (
    <span>
      {day ? <SiteLink href={day.href}>{day.label}</SiteLink> : null}
      {sub}
    </span>
  );
}

export function GameBoard({ board }: { board: Board }) {
  const moment = useGameMoment();
  const shown = moment ? boardAt(board, moment) : board;
  return (
    <div className="ga-board" data-none={shown.kind === "none" ? "" : undefined}>
      <Matchup
        // A game without a number keeps the shape: an empty gray tile and bare lines.
        kind={shown.kind === "none" ? "sealed" : shown.kind}
        percent={shown.percent ?? "–"}
        code={shown.code}
        caption={shown.caption}
        headline={shown.headline}
        sub={<Sub board={board} />}
        away={side(shown.away)}
        home={side(shown.home)}
        still={moment !== null}
      />
    </div>
  );
}
