"use client";

import { SortHeader } from "@/components/live/SortHeader";
import { TeamLogo } from "@/components/live/TeamLogo";
import { OpenTableRow } from "@/components/ui/OpenTableRow";
import { TextLink } from "@/components/ui/TextLink";
import { SeasonBars } from "@/app/players/SeasonBars";
import { useSeason, type SeasonSeed } from "@/app/players/useSeason";
import { bestText } from "@/lib/view/player-season";
import { MIN_TRUE_SHOTS, statusHeavy, statusSentence, statusWord, type PlayerRow, type SortKey } from "@/lib/view/player-rows";
import { formatScore, playerHref } from "@/lib/view/players";
import { teamDisplay, teamHref } from "@/lib/view/teams";

type StatKey = Exclude<SortKey, "name" | "team" | "status">;

type Column = {
  key: StatKey;
  head: string;
  spoken: string;
  /**
   * The narrowest layout with room for it: 0 every one, 640, 1024 or 1280. A narrower one has
   * it in the opened row instead, and in the table while the table is sorted by it.
   * "sorted": only then, at any width.
   */
  from: 0 | 640 | 1024 | 1280 | "sorted";
  /** What the opened row calls it; null where it says it another way. */
  more: string | null;
  percent?: true;
};

const COLUMNS: readonly Column[] = [
  { key: "games", head: "Games", spoken: "Games played", from: 640, more: null },
  { key: "starts", head: "Starts", spoken: "Starts", from: "sorted", more: null },
  { key: "minutes", head: "Min", spoken: "Minutes", from: 640, more: "minutes" },
  { key: "points", head: "Pts", spoken: "Points", from: 0, more: null },
  { key: "rebounds", head: "Reb", spoken: "Rebounds", from: 0, more: null },
  { key: "assists", head: "Ast", spoken: "Assists", from: 0, more: null },
  { key: "steals", head: "Stl", spoken: "Steals", from: 1024, more: "steals" },
  { key: "blocks", head: "Blk", spoken: "Blocks", from: 1024, more: "blocks" },
  { key: "turnovers", head: "TO", spoken: "Turnovers", from: 1024, more: "turnovers" },
  { key: "fieldGoal", head: "FG%", spoken: "Field goal percent", from: 1280, more: "field goals", percent: true },
  { key: "threePoint", head: "3P%", spoken: "Three-point percent", from: 1280, more: "threes", percent: true },
  { key: "freeThrow", head: "FT%", spoken: "Free throw percent", from: 1280, more: "free throws", percent: true },
  { key: "trueShooting", head: "TS%", spoken: "True shooting percent", from: 640, more: "true shooting", percent: true },
];

/** v-players.css shows a column by its class: from its width up, or while the table is sorted by it. */
const statClass = (column: Column, sort: SortKey) =>
  `ply-stat ply-from-${column.from}${sort === column.key ? " ply-on" : ""}${column.key === "assists" ? " ply-gives-way" : ""}`;

/** Place, name, status, the columns above, 548 score, the plus. */
const COLUMN_COUNT = COLUMNS.length + 5;

function Figure({ row, column }: { row: PlayerRow; column: Column }) {
  const value = row[column.key];
  if (value !== null) return column.key === "games" || column.key === "starts" ? value : value.toFixed(1);
  const reason =
    row.games === 0 ? "no games this season" : column.key === "trueShooting" ? `fewer than ${MIN_TRUE_SHOTS} true shots` : "no attempts";
  return (
    <span title={reason}>
      <span aria-hidden>–</span>
      <span className="sr-only">{reason}</span>
    </span>
  );
}

/** What an opened row holds: his status in words, his best game, his season as bars, and the figures its table has no room for. */
function Panel({ row, seed }: { row: PlayerRow; seed: SeasonSeed }) {
  const season = useSeason(row.id, row.teamId, seed);
  const status = statusSentence(row.status);
  const most = season ? bestText(season) : null;
  return (
    <div className="ply-panel">
      <div className="ply-panel-words">
        {status ? <p>{status}</p> : null}
        <p>{most ?? <>&nbsp;</>}</p>
        <p className="v-gray">
          {row.starts} {row.starts === 1 ? "start" : "starts"} in {row.games} {row.games === 1 ? "game" : "games"}
        </p>
        <p className="ply-panel-links">
          <TextLink href={playerHref(row.id)}>Game log</TextLink>
          <TextLink href={teamHref(row.teamId)}>{teamDisplay(row.teamId).shortName}</TextLink>
        </p>
      </div>
      <SeasonBars name={row.name} season={season} games={row.games} size="row" />
      <dl className="ply-more">
        {COLUMNS.filter((column) => column.more !== null).map((column) => (
          <div key={column.key} className={`ply-until-${column.from}`}>
            <dt>{column.more}</dt>
            <dd>
              <Figure row={row} column={column} />
              {column.percent && row[column.key] !== null ? "%" : ""}
            </dd>
          </div>
        ))}
        <div className="ply-until-1024">
          <dt>548 score</dt>
          <dd>{formatScore(row.score)}</dd>
        </div>
      </dl>
    </div>
  );
}

/** The table: a row a player, opening in place. Every column sorts but the 548 score, which is not a ranking. */
export function PlayersList({
  rows,
  sort,
  descending,
  onSort,
  open,
  onOpen,
  seed,
  scoreLabel,
}: {
  rows: readonly PlayerRow[];
  sort: SortKey;
  descending: boolean;
  onSort: (key: SortKey) => void;
  /** Athlete ID of the opened row. */
  open: string | null;
  onOpen: (id: string | null) => void;
  seed: SeasonSeed;
  scoreLabel: string;
}) {
  const head = (key: SortKey) => ({ active: sort === key, descending, onSort: () => onSort(key) });
  // Sorted by a column a narrow table has no room for, that table shows it in place of assists.
  const sorted = COLUMNS.find((column) => column.key === sort)?.from ?? 0;
  return (
    <table className="v-table v-table-sticky v-table-open ply-table" data-sorted={sorted}>
      <caption className="sr-only">Players, per game played</caption>
      <thead>
        <tr>
          <th scope="col" className="v-left ply-place">
            <span className="sr-only">Place</span>
          </th>
          <SortHeader label="Player" {...head("name")} />
          <SortHeader label="Status" className="ply-status" {...head("status")} />
          {COLUMNS.map((column) => (
            <SortHeader
              key={column.key}
              label={
                <>
                  <span aria-hidden>{column.head}</span>
                  <span className="sr-only">{column.spoken}</span>
                </>
              }
              title={column.spoken}
              align="right"
              className={statClass(column, sort)}
              {...head(column.key)}
            />
          ))}
          <th scope="col" className="ply-score" title={scoreLabel}>
            548 score
          </th>
          <th scope="col">
            <span className="sr-only">Open</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const team = `${teamDisplay(row.teamId).code}${row.position ? `, ${row.position}` : ""}`;
          const status = statusWord(row.status);
          return (
            <OpenTableRow
              key={row.id}
              columns={COLUMN_COUNT}
              open={open === row.id}
              onToggle={(next) => onOpen(next ? row.id : null)}
              before={<td className="v-left v-gray ply-place">{index + 1}</td>}
              name={
                <span className="ply-cell">
                  <TeamLogo teamId={row.teamId} size={30} />
                  <span className="ply-cell-words">
                    <span className={row.name.length > 21 ? "ply-cell-name ply-cell-long" : "ply-cell-name"}>{row.name}</span>
                    <span className="ply-cell-team">
                      {team}
                      {sort === "status" && status ? <span className="ply-cell-status">, {status}</span> : null}
                    </span>
                  </span>
                </span>
              }
              cells={
                <>
                  <td className={statusHeavy(row.status) ? "v-left ply-status" : "v-left v-gray ply-status"}>
                    {status || <span className="sr-only">Not listed</span>}
                  </td>
                  {COLUMNS.map((column) => (
                    <td key={column.key} className={statClass(column, sort)}>
                      <Figure row={row} column={column} />
                    </td>
                  ))}
                  <td className="v-gray ply-score">{formatScore(row.score)}</td>
                </>
              }
            >
              <Panel row={row} seed={seed} />
            </OpenTableRow>
          );
        })}
      </tbody>
    </table>
  );
}
