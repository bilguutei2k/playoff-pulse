"use client";

import { useId, useMemo, useRef, type KeyboardEvent, type ReactNode } from "react";
import {
  RATINGS_DEFAULT,
  defaultDescending,
  parseRatingsQuery,
  queryRatings,
  rankKey,
  ratingsPlaces,
  serializeRatingsQuery,
  type RatingsFilter,
  type RatingsSortKey,
} from "@/app/rankings/query";
import { Hint } from "@/components/live/Hint";
import { RatingAxis, RatingStrip } from "@/components/live/RatingStrip";
import { RatingSparkline } from "@/components/live/RatingSparkline";
import { SortHeader } from "@/components/live/SortHeader";
import { TeamLink } from "@/components/live/TeamLink";
import { useQueryState } from "@/components/live/useQueryState";
import { formatShortDay } from "@/lib/utils/dates";
import { formatChance } from "@/lib/utils/format";
import { formatRating } from "@/lib/view/odds";
import { formatEloChange } from "@/lib/view/rating-format";
import type { RatingsRow, RatingsView } from "@/lib/view/ratings";
import { CLASSIC_HINT, LEGEND, NOW_HINT, RATING_HINT, TITLE_HINT, change7Hint, narrowNote, phoneKey, seasonHint } from "@/lib/view/ratings-copy";
import { formatRecord, teamColor } from "@/lib/view/teams";

const FILTERS: Array<{ key: RatingsFilter; label: string }> = [
  { key: "League", label: "All 30" },
  { key: "East", label: "East" },
  { key: "West", label: "West" },
];

const SORTED_BY: Record<RatingsSortKey, string> = {
  rating: "rating",
  team: "team name",
  record: "record",
  now: "rating now",
  change7: "change in 7 days",
  classic: "Classic Elo",
  champion: "title odds",
};

const rangeLabel = (elo: number, band: number) => `likely range ${elo - band} to ${elo + band}`;

function stripLabel({ elo, band, eloNow }: RatingsRow): string {
  return [
    `Rating ${elo}`,
    band === null ? null : rangeLabel(elo, band),
    eloNow === null ? null : `now ${eloNow}`,
  ]
    .filter(Boolean)
    .join(", ");
}

function sparkLabel(values: readonly number[], since: string): string {
  return `Rating since ${formatShortDay(since)}: ${values[0]} then, ${values.at(-1)} now, high ${Math.max(...values)}, low ${Math.min(...values)}`;
}

/** Two figures in one cell: the number, then a smaller grey one in its own slot (under it on phones). */
function Pair({ main, detail, className = "" }: { main: ReactNode; detail: ReactNode; className?: string }) {
  return (
    <span className={`rt-pair ${className}`}>
      <span>{main}</span>
      <span className="rt-detail">{detail}</span>
    </span>
  );
}

function Legend({ view }: { view: RatingsView }) {
  return (
    <p aria-hidden className="rt-legend">
      <span>
        <i className="rt-key-full" />
        {LEGEND.full}
      </span>
      {view.modeled ? (
        <span>
          <i className="rt-key-now" />
          <span>
            {LEGEND.now}
            <span className="max-sm:hidden">{LEGEND.nowDetail}</span>
          </span>
        </span>
      ) : null}
      {view.band ? (
        <span>
          <i className="rt-key-range" />
          {LEGEND.range}
        </span>
      ) : null}
    </p>
  );
}

/**
 * The 30 ratings on one axis. Filter and sort live in the URL (src/app/rankings/query.ts);
 * the server renders the default, so the first paint and hydration agree.
 *
 * Below 768 px each team is two rows: its figures, then its strip across the full width.
 * The strip row repeats numbers already read, so assistive technology skips it.
 */
export function RatingsTable({ view, exact }: { view: RatingsView; /** Past the regular season, 0% and 100% are facts. */ exact: boolean }) {
  const [query, setQuery] = useQueryState(RATINGS_DEFAULT, parseRatingsQuery, serializeRatingsQuery);
  const { view: filter, sort } = query;
  const id = useId();
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const { rows, modeled, classicShown, axis, spark } = view;

  const shown = useMemo(() => queryRatings(rows, query), [rows, query]);
  // The # column follows the sort: a team's place among all 30 in the sorted column.
  const rankedBy = rankKey(rows, sort.key);
  const places = useMemo(() => ratingsPlaces(rows, rankedBy), [rows, rankedBy]);

  const setFilter = (next: RatingsFilter) => setQuery({ ...query, view: next }, "replace");
  const sortBy = (key: RatingsSortKey) =>
    setQuery(
      { ...query, sort: sort.key === key ? { key, descending: !sort.descending } : { key, descending: defaultDescending(key) } },
      "replace",
    );

  // Tabs: one tab stop, arrows move and select (WAI-ARIA tabs with automatic activation).
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = FILTERS.length - 1;
    const steps: Record<string, number> = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last };
    const next = steps[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setFilter(FILTERS[next].key);
    tabs.current[next]?.focus();
  };

  const header = (key: RatingsSortKey, label: ReactNode, options: { hint?: ReactNode; hintLabel?: string; title?: string; align?: "left" | "right"; className?: string } = {}) => (
    <SortHeader
      label={label}
      active={sort.key === key}
      descending={sort.descending}
      onSort={() => sortBy(key)}
      align={options.align ?? "right"}
      title={options.title}
      hint={options.hint}
      hintLabel={options.hintLabel}
      className={options.className}
    />
  );

  return (
    <div>
      <div className="rt-controls">
        <div role="tablist" aria-label="Conference" className="flex gap-6 text-[15px]">
          {FILTERS.map(({ key, label }, index) => (
            <button
              key={key}
              ref={(element) => {
                tabs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`${id}-${key}`}
              aria-selected={filter === key}
              aria-controls={`${id}-panel`}
              tabIndex={filter === key ? 0 : -1}
              onClick={() => setFilter(key)}
              onKeyDown={(event) => onTabKey(event, index)}
              className={`inline-flex h-11 items-center decoration-2 underline-offset-8 ${
                filter === key ? "font-bold text-ink underline" : "text-ink-2 hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Legend view={view} />
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${filter}`}>
        <table className="tb ratings-table">
          <caption className="sr-only">
            Team ratings, {filter === "League" ? "all 30 teams" : `${filter}ern Conference`}, sorted by {SORTED_BY[sort.key]}. Column headings sort the
            table.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="rt-rank">
                <span aria-hidden>#</span>
                <span className="sr-only">Rank by {SORTED_BY[rankedBy]}</span>
              </th>
              {header("team", "Team", { align: "left", title: "Sort by team name" })}
              {header("record", "Record", { className: "rt-xl" })}
              {header("rating", "Rating", { hint: RATING_HINT })}
              <th scope="col" className="rt-strip rt-md">
                <span className="sr-only">Rating, likely range and rating now, on one scale</span>
                <RatingAxis axis={axis} />
              </th>
              {modeled ? header("now", "Now", { hint: NOW_HINT, className: "rt-now" }) : null}
              {header("change7", "7 days", { hint: change7Hint(view.change7Since) })}
              {spark ? (
                <th scope="col" className="rt-season">
                  Season
                  <Hint label="Season">{seasonHint(spark.since)}</Hint>
                </th>
              ) : null}
              {classicShown ? header("classic", "Classic Elo", { hint: CLASSIC_HINT, className: "rt-lg rt-classic" }) : null}
              {header("champion", "Title", { title: TITLE_HINT, className: "rt-lg" })}
            </tr>
            <tr aria-hidden className="rt-narrow rt-axis-row">
              <td />
              <td colSpan={modeled ? 4 : 3}>
                <RatingAxis axis={axis} />
              </td>
            </tr>
          </thead>
          {shown.map((row) => {
            const color = teamColor(row.teamId);
            const marks = { elo: row.elo, band: row.band, eloNow: row.eloNow, axis, color };
            return (
              // One body per team: its two rows on a phone are one group.
              <tbody key={row.teamId}>
                <tr>
                  <td className="rt-rank nm">{places.get(row.teamId) ?? "–"}</td>
                  <th scope="row" className="rt-team">
                    <TeamLink teamId={row.teamId} form={{ base: "short", xl: "full" }} logo={24} className="font-bold" />
                    <span className="num rt-detail rt-record">{formatRecord(row.wins, row.losses)}</span>
                  </th>
                  <td className="nm rt-xl">{formatRecord(row.wins, row.losses)}</td>
                  <td className="nm">
                    <Pair main={row.elo} detail={formatRating(row.points)} className="rt-rating" />
                    {/* On phones the strip that says this is skipped (its own row below). */}
                    {row.band === null ? null : <span className="sr-only md:hidden">, {rangeLabel(row.elo, row.band)}</span>}
                  </td>
                  <td className="rt-strip rt-md">
                    <RatingStrip {...marks} label={stripLabel(row)} />
                  </td>
                  {modeled ? (
                    <td className="nm">{row.eloNow === null ? "–" : <Pair main={row.eloNow} detail={formatEloChange(row.cost!)} />}</td>
                  ) : null}
                  <td className={`nm ${row.change7 ? "" : "rt-quiet"}`}>{row.change7 === null ? "–" : formatEloChange(row.change7)}</td>
                  {spark ? (
                    <td className="rt-season">
                      {row.spark ? (
                        <RatingSparkline values={row.spark} x={spark.x} span={spark.span} color={color} label={sparkLabel(row.spark, spark.since)} />
                      ) : null}
                    </td>
                  ) : null}
                  {classicShown ? (
                    <td className="nm rt-lg rt-classic">{row.classic ? <Pair main={row.classic.elo} detail={`#${row.classic.rank}`} /> : "–"}</td>
                  ) : null}
                  <td className={`nm rt-lg ${row.champion < 0.005 ? "rt-quiet" : ""}`}>{formatChance(row.champion, { exact })}</td>
                </tr>
                <tr aria-hidden className="rt-narrow rt-strip-row">
                  <td />
                  <td colSpan={modeled ? 4 : 3}>
                    <RatingStrip {...marks} />
                  </td>
                </tr>
              </tbody>
            );
          })}
        </table>
      </div>
      <p className="mt-3.5 text-13 text-ink-2 lg:hidden">
        <span className="md:hidden">{phoneKey(view)}</span> {narrowNote(view)}
      </p>
    </div>
  );
}
