"use client";

import { memo, useMemo, useState, type FocusEvent, type PointerEvent, type ReactNode } from "react";
import {
  defaultDescending,
  parseRatingsQuery,
  rankKey,
  ratingsOrders,
  ratingsPlaces,
  serializeRatingsQuery,
  type RatingsFilter,
  type RatingsQuery,
  type RatingsSortKey,
} from "@/app/rankings/query";
import { Sparkline } from "@/components/charts/SmallBars";
import { SiteLink } from "@/components/layout/SiteLink";
import { RatingDots } from "@/components/live/RatingDots";
import { SortButton } from "@/components/live/SortHeader";
import { TeamLink } from "@/components/live/TeamLink";
import { useQueryState } from "@/components/live/useQueryState";
import { Tabs } from "@/components/ui/Tabs";
import { formatChance } from "@/lib/utils/format";
import { rankLines, rankPath, type RankLine } from "@/lib/view/charts/rank-lines";
import { formatRating } from "@/lib/view/odds";
import { formatEloChange } from "@/lib/view/rating-format";
import type { RatingsRow, RatingsView } from "@/lib/view/ratings";
import { headTitle, linesLabel, rangeLabel, seasonHead, stripLabel } from "@/lib/view/ratings-copy";
import { dotPlace, dotScale, listFigure, type DotScale } from "@/lib/view/ratings-list";
import { formatRecord, teamColor, teamHref } from "@/lib/view/teams";

type Spark = NonNullable<RatingsView["spark"]>;

const FILTERS: Array<{ key: RatingsFilter; label: string }> = [
  { key: "League", label: "All 30" },
  { key: "East", label: "East" },
  { key: "West", label: "West" },
];

/** What the rows are in order of: in a sentence, in the list's pickers and over the list's figure. */
const ORDERS: Record<RatingsSortKey, { sorted: string; label: string; head: string }> = {
  rating: { sorted: "rating", label: "Full strength", head: "Rating" },
  now: { sorted: "rating now", label: "Now", head: "Rating" },
  lost: { sorted: "points lost to absences", label: "Lost to injuries", head: "Lost" },
  change7: { sorted: "change in 7 days", label: "7 days", head: "7 days" },
  record: { sorted: "record", label: "Record", head: "Record" },
  classic: { sorted: "Classic Elo", label: "Classic Elo", head: "Classic" },
  champion: { sorted: "title odds", label: "Title odds", head: "Title" },
  team: { sorted: "team name", label: "Team name", head: "Rating" },
};

/** One team at full strength. On a wide window a row of the left-hand table; below 1024px the list's row, with its two dots. */
const FullRow = memo(function FullRow({
  row,
  place,
  on,
  spark,
  scale,
  sortKey,
  exact,
}: {
  row: RatingsRow;
  place: number | null | undefined;
  on: boolean;
  spark: Spark | null;
  scale: DotScale;
  sortKey: RatingsSortKey;
  exact: boolean;
}) {
  const color = teamColor(row.teamId);
  const record = formatRecord(row.wins, row.losses);
  const figure = listFigure(row, sortKey, exact);
  const now = row.eloNow === null ? "–" : String(row.eloNow);
  return (
    <tr role="row" className="rk-row" data-team={row.teamId} data-on={on ? "" : undefined}>
      <td role="cell" className="rk-place">
        {place ?? "–"}
      </td>
      <th role="rowheader" scope="row" className="rk-team">
        <TeamLink teamId={row.teamId} strong logo={28} />
        <span className="rk-under">{record}</span>
      </th>
      <td role="cell" className="rk-c-record">
        {record}
      </td>
      <td role="cell" className="rk-c-dots">
        <RatingDots elo={row.elo} eloNow={row.eloNow} band={row.band} scale={scale} color={color} label={stripLabel(row)} />
      </td>
      <td role="cell" className="rk-c-now">
        {now}
        <small>{row.cost === null ? null : formatEloChange(row.cost)}</small>
      </td>
      <td role="cell" className="rk-c-spark">
        {spark && row.spark ? <Sparkline values={row.spark} shares={spark.x} span={spark.span} color={color} /> : null}
      </td>
      <td role="cell" className="rk-c-week">
        {row.change7 === null ? "–" : formatEloChange(row.change7)}
      </td>
      <td role="cell" className="rk-c-classic">
        {row.classic ? row.classic.elo : null}
      </td>
      <td role="cell" className="rk-c-title">
        {formatChance(row.champion, { exact })}
      </td>
      <td role="cell" className="rk-c-rating">
        <b>{row.elo}</b>
        <small>{formatRating(row.points)}</small>
        {row.band === null ? null : <span className="sr-only">, {rangeLabel(row.elo, row.band)}</span>}
      </td>
      <td role="cell" className="rk-c-figure">
        <b>{figure.main}</b>
        <small>{figure.detail}</small>
      </td>
    </tr>
  );
});

/** The same team with the players now out taken off. Its link repeats the one at the left, so the keyboard passes it by. */
const NowRow = memo(function NowRow({ row, on, exact }: { row: RatingsRow; on: boolean; exact: boolean }) {
  return (
    <tr role="row" className="rk-row" data-team={row.teamId} data-on={on ? "" : undefined}>
      <td role="cell" className="rk-c-rating">
        <b>{row.eloNow ?? "–"}</b>
      </td>
      <th role="rowheader" scope="row" className="rk-team">
        <SiteLink href={teamHref(row.teamId)} tabIndex={-1} className="rk-cover">
          <TeamLink teamId={row.teamId} strong logo={28} link={false} />
        </SiteLink>
      </th>
      <td role="cell" className="rk-c-lost">
        {row.cost === null ? "–" : formatEloChange(row.cost)}
      </td>
      <td role="cell" className="rk-c-title">
        {formatChance(row.champion, { exact })}
      </td>
    </tr>
  );
});

/** The lines between the two orders, on a white casing so that a line over another reads as one. The team pointed at is drawn once more, on top. */
const Lines = memo(function Lines({
  lines,
  count,
  label,
  followed,
}: {
  lines: readonly RankLine[];
  count: number;
  /** The picture in words; empty when the lines only lead the eye from a row to itself. */
  label: string;
  followed: string | null;
}) {
  const on = lines.find(({ id }) => id === followed);
  return (
    <svg className="rk-lines" viewBox={`0 0 100 ${count}`} preserveAspectRatio="none" style={{ height: `calc(var(--rk-row) * ${count})` }} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {lines.map(({ id, path, lit, core }) => (
        <g key={id} data-team={id} data-lit={lit ? "" : undefined} data-core={core ? "" : undefined}>
          <path className="rk-casing" d={path} />
          <path className="rk-line" d={path} style={lit ? { stroke: teamColor(id) } : undefined} />
          {core ? <path className="rk-core" d={path} /> : null}
        </g>
      ))}
      {on ? (
        <g data-team={on.id} className="rk-followed">
          <path className="rk-casing" d={on.path} />
          <path className="rk-line" d={on.path} style={{ stroke: teamColor(on.id) }} />
        </g>
      ) : null}
    </svg>
  );
});

function Chevron() {
  return (
    <svg width="11" height="7" viewBox="0 0 22 14" aria-hidden="true">
      <path d="M2 2L11 11L20 2" fill="none" stroke="currentColor" strokeWidth="4" />
    </svg>
  );
}

/**
 * Every team twice: in order of its rating at full strength, and in order of what the players
 * now out leave, with lines between. Pointing at a team anywhere, or reaching it with the
 * keyboard, follows it. Sorting by any other column puts both sides in that one order, row
 * beside row, and the lines lie flat: they never join two orders the page does not name.
 *
 * Below 1024px one list stands for both: a team's two dots on one scale, and one figure, the
 * one the list is in order of. The filter and the sort live in the URL (rankings/query.ts); the
 * page reads the same query on the server, so the first paint and hydration agree.
 */
export function RatingsTable({
  view,
  start,
  exact,
}: {
  view: Pick<RatingsView, "rows" | "modeled" | "classicShown" | "change7Since" | "spark">;
  /** The query the page was asked for. */
  start: RatingsQuery;
  /** Past the regular season, 0% and 100% are facts. */
  exact: boolean;
}) {
  const [query, setQuery] = useQueryState(start, parseRatingsQuery, serializeRatingsQuery);
  const [pointed, setPointed] = useState<string | null>(null);
  const { rows, modeled, classicShown, change7Since, spark } = view;
  const { view: filter, sort } = query;

  const { left, right, apart } = useMemo(() => ratingsOrders(rows, query), [rows, query]);
  // The # column follows the sort: a team's place among all 30 in the sorted column.
  const rankedBy = rankKey(rows, sort.key);
  const places = useMemo(() => ratingsPlaces(rows, rankedBy), [rows, rankedBy]);
  const scale = useMemo(() => dotScale(rows), [rows]);
  const lines = useMemo(
    () => (apart ? rankLines(left.map(({ teamId }) => teamId), right.map(({ teamId }) => teamId), teamColor) : left.map(({ teamId }, at) => ({ id: teamId, from: at, to: at, path: rankPath(at, at), lit: false, core: false }))),
    [left, right, apart],
  );
  const picture = useMemo(() => {
    if (!apart) return "";
    const most = [...lines].reverse().slice(0, 3).filter(({ lit }) => lit);
    return linesLabel(most.map(({ id, from, to }) => ({ teamId: id, from: from + 1, to: to + 1 })));
  }, [lines, apart]);
  const followed = pointed !== null && left.some(({ teamId }) => teamId === pointed) ? pointed : null;

  const go = (next: Partial<RatingsQuery>) => setQuery({ ...query, ...next }, "replace");
  const orderBy = (key: RatingsSortKey) => go({ sort: { key, descending: defaultDescending(key) } });
  const sortBy = (key: RatingsSortKey) => (sort.key === key ? go({ sort: { key, descending: !sort.descending } }) : orderBy(key));
  const href = (next: Partial<RatingsQuery>) => `/rankings${serializeRatingsQuery({ ...query, ...next })}`;

  // One set of listeners for both tables and the lines: a row or a line names its team.
  const teamAt = (target: EventTarget) => (target as Element).closest("[data-team]")?.getAttribute("data-team") ?? null;
  const onPointerOver = (event: PointerEvent<HTMLDivElement>) => {
    const onLines = (event.target as Element).closest(".rk-lines") !== null;
    // A finger on a row is a press on its link or a scroll; on the picture it points.
    if (event.pointerType === "touch" && !onLines) return;
    const team = teamAt(event.target);
    if (team) setPointed(team);
    else if (event.pointerType === "touch" || (event.target as Element).closest("thead, .rk-mid-head")) setPointed(null);
  };
  const onPointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch") setPointed(null);
  };
  const onFocus = (event: FocusEvent<HTMLDivElement>) => setPointed(teamAt(event.target));
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setPointed(null);
  };

  const head = (key: RatingsSortKey, label: ReactNode, className: string, active = sort.key === key) => (
    <th role="columnheader" scope="col" className={className} aria-sort={active ? (sort.descending ? "descending" : "ascending") : "none"}>
      <SortButton label={label} active={active} descending={sort.descending} onSort={() => sortBy(key)} title={headTitle(key, change7Since)} />
    </th>
  );
  const whose = filter === "League" ? "all 30 teams" : `${filter}ern Conference`;
  const others = (["lost", "change7", "record", "classic", "champion", "team"] as const).filter(
    (key) => (key !== "lost" || modeled) && (key !== "classic" || classicShown),
  );
  const other = others.find((key) => key === sort.key);

  return (
    <div className={modeled ? "rk" : "rk rk-alone"}>
      <div className="rk-heads">
        <h3>Full strength</h3>
        <Tabs label="Conference" items={FILTERS.map(({ key, label }) => ({ key, label, href: href({ view: key }) }))} current={filter} onSelect={(key) => go({ view: key })} />
        {modeled ? (
          <h3>
            Now <span>after injuries</span>
          </h3>
        ) : null}
      </div>

      <div className="rk-controls">
        <nav aria-label="Order by" className="v-tabs">
          {(modeled ? (["rating", "now"] as const) : (["rating"] as const)).map((key) => (
            <SiteLink
              key={key}
              href={href({ sort: { key, descending: true } })}
              replace
              scroll={false}
              className="v-tab rk-tab"
              data-label={ORDERS[key].label}
              aria-current={sort.key === key ? "true" : undefined}
              onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                orderBy(key);
              }}
            >
              <span>
                <i aria-hidden className={key === "rating" ? "rk-ring" : "rk-dot"} />
                {ORDERS[key].label}
              </span>
            </SiteLink>
          ))}
          <label className="v-tab v-pick rk-pick" aria-current={other ? "true" : undefined}>
            <span aria-hidden>
              {other === "team" ? "Team" : other ? ORDERS[other].head : "More"}
              <Chevron />
            </span>
            <select aria-label="Order by another number" value={other ?? ""} onChange={(event) => orderBy(event.target.value as RatingsSortKey)}>
              <option value="" disabled>
                Order by
              </option>
              {others.map((key) => (
                <option key={key} value={key}>
                  {ORDERS[key].label}
                </option>
              ))}
            </select>
          </label>
        </nav>
        <label className="v-tab v-pick rk-pick rk-pick-end">
          <span aria-hidden>
            {FILTERS.find(({ key }) => key === filter)!.label}
            <Chevron />
          </span>
          <select aria-label="Conference" value={filter} onChange={(event) => go({ view: event.target.value as RatingsFilter })}>
            {FILTERS.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className="rk-pair"
        data-follow={followed ? "" : undefined}
        data-sort={sort.key}
        onPointerOver={onPointerOver}
        onPointerLeave={onPointerLeave}
        onFocus={onFocus}
        onBlur={onBlur}
      >
        <table role="table" className="rk-table rk-full" aria-label={`Team ratings at full strength, ${whose}, in order of ${ORDERS[sort.key].sorted}. Column headings sort the table.`}>
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col" className="rk-place">
                <span aria-hidden>#</span>
                <span className="sr-only">Place by {ORDERS[rankedBy].sorted}</span>
              </th>
              {head("team", "Team", "rk-team")}
              {head("record", "Record", "rk-c-record")}
              <th role="columnheader" scope="col" className="rk-c-dots">
                <span className="sr-only">Full strength and now on one scale</span>
                <span aria-hidden className="rk-average" style={{ left: `${dotPlace(1500, scale)}%` }}>
                  1500
                </span>
              </th>
              {head("now", "Now", "rk-c-now")}
              <th role="columnheader" scope="col" className="rk-c-spark">
                {spark ? seasonHead(spark.since) : null}
              </th>
              {head("change7", "7 days", "rk-c-week")}
              {classicShown ? head("classic", "Classic", "rk-c-classic") : <th role="columnheader" scope="col" className="rk-c-classic" />}
              {head("champion", "Title", "rk-c-title")}
              {head("rating", "Rating", "rk-c-rating")}
              <th role="columnheader" scope="col" className="rk-c-figure" aria-sort={sort.descending ? "descending" : "ascending"}>
                <SortButton
                  label={ORDERS[sort.key].head}
                  active
                  descending={sort.descending}
                  onSort={() => go({ sort: { ...sort, descending: !sort.descending } })}
                  title="Turn the order around"
                />
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {left.map((row) => (
              <FullRow
                key={row.teamId}
                row={row}
                place={places.get(row.teamId)}
                on={row.teamId === followed}
                spark={spark}
                scale={scale}
                sortKey={sort.key}
                exact={exact}
              />
            ))}
          </tbody>
        </table>

        {modeled ? (
          <>
            <div className="rk-mid">
              <div className="rk-mid-head">
                {apart ? null : (
                  <button type="button" onClick={() => orderBy("rating")}>
                    Back to both orders
                  </button>
                )}
              </div>
              <Lines lines={lines} count={left.length} label={picture} followed={followed} />
            </div>
            <table role="table" className="rk-table rk-now" aria-label={`Team ratings now, after injuries, ${whose}, in order of ${apart ? ORDERS.now.sorted : ORDERS[sort.key].sorted}.`}>
              <thead role="rowgroup">
                <tr role="row">
                  {head("now", "Rating", "rk-c-rating", sort.key === "now" || apart)}
                  <th role="columnheader" scope="col" className="rk-team">
                    Team
                  </th>
                  {head("lost", "Lost", "rk-c-lost")}
                  {head("champion", "Title", "rk-c-title")}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {right.map((row) => (
                  <NowRow key={row.teamId} row={row} on={row.teamId === followed} exact={exact} />
                ))}
              </tbody>
            </table>
          </>
        ) : null}
      </div>
    </div>
  );
}
