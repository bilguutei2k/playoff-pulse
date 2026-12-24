"use client";

import { useState } from "react";
import { TableScroll } from "@/components/layout/TableScroll";
import { SiteLink } from "@/components/layout/SiteLink";
import { SortHeader } from "@/components/live/SortHeader";

/** A player's season figures for this team, in the order of `COLUMNS`; null prints a dash. */
export type StatRow = { id: string; name: string; figures: ReadonlyArray<number | null>; score: string };

const COLUMNS: ReadonlyArray<{ label: string; title: string; whole?: boolean }> = [
  { label: "GP", title: "Games played", whole: true },
  { label: "GS", title: "Games started", whole: true },
  { label: "Min", title: "Minutes a game" },
  { label: "Pts", title: "Points a game" },
  { label: "Reb", title: "Rebounds a game" },
  { label: "Ast", title: "Assists a game" },
  { label: "Stl", title: "Steals a game" },
  { label: "Blk", title: "Blocks a game" },
  { label: "TO", title: "Turnovers a game" },
  { label: "FG%", title: "Field goal percentage" },
  { label: "3P%", title: "Three-point percentage" },
  { label: "FT%", title: "Free throw percentage" },
];
const NAME = -1;
const MINUTES = 2;

/** The roster's season figures, sortable by every column but the 548 score, which is never a ranking. */
export function TeamStats({ rows, caption }: { rows: readonly StatRow[]; caption: string }) {
  const [sort, setSort] = useState({ column: MINUTES, descending: true });
  const by = (column: number) =>
    setSort((now) => ({ column, descending: now.column === column ? !now.descending : column !== NAME }));
  const sorted = [...rows].sort((a, b) => {
    const names = a.name.localeCompare(b.name, "en");
    if (sort.column === NAME) return sort.descending ? -names : names;
    const [x, y] = [a.figures[sort.column], b.figures[sort.column]];
    // Players without the figure stay last either way.
    if (x === null || y === null) return x === y ? names : x === null ? 1 : -1;
    return (sort.descending ? y - x : x - y) || names;
  });
  return (
    <TableScroll label="Season figures">
      <table className="v-table te-stats">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <SortHeader label="Player" active={sort.column === NAME} descending={sort.descending} onSort={() => by(NAME)} />
            {COLUMNS.map((column, index) => (
              <SortHeader
                key={column.label}
                label={column.label}
                title={column.title}
                align="right"
                active={sort.column === index}
                descending={sort.descending}
                onSort={() => by(index)}
              />
            ))}
            <th scope="col">548 score</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.id}>
              <th scope="row">
                <SiteLink href={`/players/${row.id}`} className="te-name">
                  {row.name}
                </SiteLink>
              </th>
              {row.figures.map((value, index) => (
                <td key={index} className={sort.column === index ? "te-sorted" : undefined}>
                  {value === null ? "–" : COLUMNS[index].whole ? value : value.toFixed(1)}
                </td>
              ))}
              <td>{row.score}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}
