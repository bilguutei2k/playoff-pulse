"use client";

/**
 * Every team: one row each, by conference, sorted by any of its numbers. A row opens in place
 * to the rest: the chance of each seed as a number, the wins behind the bar, the rating with
 * its absences off, the play-in and every round. The team's name leads to its page.
 *
 * The conference and the sort live in the address. A narrow window shows fewer columns; when
 * the table is sorted by one that is not there, that column takes a place, so the numbers that
 * order the rows can always be read.
 */
import { useId, useState } from "react";
import {
  ODDS_DEFAULT,
  SORT_NAMES,
  defaultDescending,
  oddsOrder,
  parseOddsQuery,
  serializeOddsQuery,
  type OddsPlace,
  type OddsQuery,
  type OddsSortKey,
  type OddsView,
} from "@/app/odds/query";
import { SeedBars, SeedChart } from "@/components/charts/SmallBars";
import { SortHeader } from "@/components/live/SortHeader";
import { TeamLink } from "@/components/live/TeamLink";
import { useQueryState } from "@/components/live/useQueryState";
import { Plus } from "@/components/ui/OpenRow";
import { SectionHead } from "@/components/ui/SectionHead";
import { Tabs } from "@/components/ui/Tabs";
import { TextLink } from "@/components/ui/TextLink";
import { formatChance } from "@/lib/utils/format";
import type { OddsRow } from "@/lib/view/odds";
import { seedGroups, winsAxis, winsPlace, type WinsAxis } from "@/lib/view/odds-table";
import { formatElo } from "@/lib/view/rating-format";
import { formatRecord, teamColor, teamDisplay, teamHref } from "@/lib/view/teams";

const VIEWS: Array<{ key: OddsView; label: string }> = [
  { key: "East", label: "East" },
  { key: "West", label: "West" },
  { key: "League", label: "All 30" },
];
const SEEDS = Array.from({ length: 15 }, (_, i) => i + 1);
/**
 * The columns every window shows: the place, the team, two figures and the plus. A panel spans
 * these and draws itself as wide as the table (v-odds.css), because a span past the columns on
 * screen would add columns to the table and push the others aside.
 */
const ALWAYS_SHOWN = 5;

type ChanceKey = "playIn" | "makePlayoffs" | "topSix" | "reachConferenceFinals" | "reachFinals" | "champion";
type FigureKey = Exclude<OddsSortKey, "team">;

const HEADS: Record<FigureKey, { label: string; title: string }> = {
  rating: { label: "Rating", title: "The 548 rating at full strength" },
  ratingNow: { label: "Now", title: "The rating without the players the season odds count as out" },
  projectedWins: { label: "Wins", title: "Average final wins across the simulations" },
  playIn: { label: "Play-in", title: "Chance of finishing 7th to 10th and playing in the play-in tournament" },
  makePlayoffs: { label: "Playoffs", title: "Chance of reaching the playoffs, directly or through the play-in" },
  topSix: { label: "Top six", title: "Chance of a top-six seed, which skips the play-in" },
  reachConferenceFinals: { label: "Conf. finals", title: "Chance of reaching the conference finals" },
  reachFinals: { label: "Finals", title: "Chance of reaching the NBA Finals" },
  champion: { label: "Title", title: "Chance of winning the championship" },
};

/** The figure columns: what each holds and where it shows. `extra` is the sorted one when the window has no place for it. */
function figureColumns(sort: OddsSortKey): Array<{ key: FigureKey; show: string }> {
  const rating = sort === "ratingNow" ? "ratingNow" : "rating";
  const six = sort === "playIn" ? "playIn" : "topSix";
  const wide = sort === rating || sort === "reachConferenceFinals" || sort === "reachFinals";
  const extra = wide || sort === six ? (sort as FigureKey) : null;
  return [
    { key: rating, show: "od-from-1024" },
    { key: "projectedWins", show: "od-from-640" },
    ...(extra ? [{ key: extra, show: wide ? "od-below-1024" : "od-below-640" }] : []),
    { key: "makePlayoffs", show: extra ? "od-from-640" : "" },
    { key: six, show: wide ? "od-from-1024" : "od-from-640" },
    { key: "reachConferenceFinals", show: "od-from-1024" },
    { key: "reachFinals", show: "od-from-1024" },
    { key: "champion", show: "" },
  ];
}
/** The drawn order: the wins' range and the seeds stand between the wins and the chances. */
const BEFORE_SEEDS = 2;

/** Bold from an even chance up, gray under one percent. */
function chanceClass(chance: number): string | undefined {
  return chance >= 0.495 ? "od-likely" : chance < 0.005 ? "v-gray" : undefined;
}

function figure(row: OddsRow, key: FigureKey, exact: boolean): string {
  if (key === "rating") return formatElo(row.rating);
  if (key === "ratingNow") return row.ratingNow === null ? "–" : formatElo(row.ratingNow);
  if (key === "projectedWins") return String(Math.round(row.projectedWins));
  return formatChance(row[key], { exact });
}

const isChance = (key: FigureKey): key is ChanceKey => key !== "rating" && key !== "ratingNow" && key !== "projectedWins";
/** Wins are always bold and a rating only when sorted by; a chance keeps its own weight. */
const figureClass = (row: OddsRow, key: FigureKey, sorted: boolean) =>
  isChance(key) ? chanceClass(row[key]) : key === "projectedWins" || sorted ? "od-likely" : undefined;

/** The average as a mark on the band that holds 8 in 10 simulations, all on one axis. */
function WinsRange({ row, axis }: { row: OddsRow; axis: WinsAxis }) {
  const [lo, hi, mean] = [row.projectedWinsP10, row.projectedWinsP90, row.projectedWins].map((wins) => winsPlace(wins, axis));
  return (
    <span className="od-range" role="img" aria-label={`${row.projectedWinsP10} to ${row.projectedWinsP90} wins in 8 of 10 simulations`}>
      <i style={{ left: `${lo}%`, width: `${hi - lo}%`, background: teamColor(row.teamId) }} />
      <u style={{ left: `${mean}%` }} />
    </span>
  );
}

function Panel({ row, exact }: { row: OddsRow; exact: boolean }) {
  const [straight, playIn, out] = seedGroups(row);
  const chance = (value: number) => formatChance(value, { exact });
  const figures: Array<[string, string]> = [
    ["Record", formatRecord(row.wins, row.losses)],
    ["Projected record", formatRecord(Math.round(row.projectedWins), Math.round(row.projectedLosses))],
    ["Wins in 8 of 10 simulations", `${row.projectedWinsP10} to ${row.projectedWinsP90}`],
    ["Rating at full strength", formatElo(row.rating)],
    ...(row.ratingNow === null ? [] : [["Rating now, absences off", formatElo(row.ratingNow)] as [string, string]]),
    ["Playoffs", chance(row.makePlayoffs)],
    ["Semifinals", chance(row.reachSemifinals)],
    ["Conference finals", chance(row.reachConferenceFinals)],
    ["Finals", chance(row.reachFinals)],
    ["Title", chance(row.champion)],
  ];
  return (
    <div className="od-panel">
      <div>
        <h3>Where they finish</h3>
        <SeedChart shares={row.seeds} color={teamColor(row.teamId)} />
        <div className="od-groups">
          <span>
            <b>{chance(straight)}</b> Straight in
          </span>
          <span>
            <b>{chance(playIn)}</b> Play-in
          </span>
          <span>
            <b>{chance(out)}</b> Out
          </span>
        </div>
      </div>
      <div>
        <dl className="od-figures">
          {figures.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <TextLink href={teamHref(row.teamId)}>{`${teamDisplay(row.teamId).shortName} page`}</TextLink>
      </div>
    </div>
  );
}

function Row({
  place: { row, place, cut },
  columns,
  sort,
  axis,
  exact,
}: {
  place: OddsPlace;
  columns: ReturnType<typeof figureColumns>;
  sort: OddsSortKey;
  axis: WinsAxis;
  exact: boolean;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const cell = ({ key, show }: (typeof columns)[number]) => (
    <td key={`${key}-${show}`} className={[show, figureClass(row, key, sort === key)].filter(Boolean).join(" ") || undefined}>
      {figure(row, key, exact)}
    </td>
  );
  return (
    <>
      <tr
        className={cut ? "v-open-row od-cut" : "v-open-row"}
        data-open={open ? "" : undefined}
        onClick={(event) => {
          // The name keeps its press, and so does a selection the reader is making.
          if ((event.target as Element).closest("a, button") || window.getSelection()?.toString()) return;
          setOpen(!open);
        }}
      >
        <td className="v-left v-gray">
          {place}
          {cut ? <span className="sr-only">{cut === "play-in" ? ", in the play-in places from here" : ", out of the play-in from here"}</span> : null}
        </td>
        <th scope="row">
          <TeamLink teamId={row.teamId} strong logo={30} />
        </th>
        <td className="od-from-640 v-gray">{formatRecord(row.wins, row.losses)}</td>
        {columns.slice(0, BEFORE_SEEDS).map(cell)}
        <td className="od-from-1024 od-range-cell">
          <WinsRange row={row} axis={axis} />
        </td>
        <td className="od-seeds">
          <span>
            <SeedBars shares={row.seeds} color={teamColor(row.teamId)} />
          </span>
        </td>
        {columns.slice(BEFORE_SEEDS).map(cell)}
        <td className="v-open-end">
          <button
            type="button"
            className="od-open"
            aria-expanded={open}
            aria-controls={open ? panel : undefined}
            aria-label={`${teamDisplay(row.teamId).name}: every number`}
            onClick={() => setOpen(!open)}
          >
            <Plus />
          </button>
        </td>
      </tr>
      {open ? (
        <tr id={panel} className="v-open-body">
          <td colSpan={ALWAYS_SHOWN}>
            <Panel row={row} exact={exact} />
          </td>
        </tr>
      ) : null}
    </>
  );
}

export function EveryTeam({ rows, exact, initial = ODDS_DEFAULT }: { rows: OddsRow[]; exact: boolean; initial?: OddsQuery }) {
  const [query, setQuery] = useQueryState(initial, parseOddsQuery, serializeOddsQuery);
  const { view, sort } = query;
  const modeled = rows.some((row) => row.ratingNow !== null);
  const axis = winsAxis(rows);
  const columns = figureColumns(sort.key);
  const names = SORT_NAMES.filter(({ key }) => key !== "ratingNow" || modeled);
  const sortBy = (key: OddsSortKey, descending = defaultDescending(key)) => setQuery({ ...query, sort: { key, descending } }, "replace");
  const press = (key: OddsSortKey) => sortBy(key, sort.key === key ? !sort.descending : undefined);
  const head = ({ key, show }: (typeof columns)[number]) => (
    <SortHeader
      key={`${key}-${show}`}
      label={HEADS[key].label}
      title={HEADS[key].title}
      align="right"
      active={sort.key === key}
      descending={sort.descending}
      onSort={() => press(key)}
      className={`od-${key} ${show}`}
    />
  );
  return (
    <>
      <div className="od-head">
        <SectionHead
          id="every-team"
          title="Every team"
          note={
            <label className="v-pick od-pick">
              <span aria-hidden>
                {`by ${SORT_NAMES.find(({ key }) => key === sort.key)?.name}`}
                {sort.descending === defaultDescending(sort.key) ? "" : ", reversed"}
              </span>
              <svg width="13" height="8" viewBox="0 0 22 14" aria-hidden="true">
                <path d="M2 2L11 11L20 2" fill="none" stroke="currentColor" strokeWidth="4" />
              </svg>
              <select aria-label="Sort the table by" value={sort.key} onChange={(event) => sortBy(event.target.value as OddsSortKey)}>
                {names.map(({ key, name }) => (
                  <option key={key} value={key}>
                    {name.charAt(0).toUpperCase() + name.slice(1)}
                  </option>
                ))}
              </select>
            </label>
          }
          right={
            <Tabs
              label="Conference"
              current={view}
              items={VIEWS.map(({ key, label }) => ({ key, label, href: `/odds${serializeOddsQuery({ ...query, view: key })}` }))}
              onSelect={(next) => setQuery({ ...query, view: next }, "replace")}
            />
          }
        />
      </div>
      <div className="od-table-box">
        <table className="v-table v-table-sticky v-table-open od-table">
          <caption className="sr-only">
            {`${view === "League" ? "All 30 teams" : `${view}ern Conference`}: record, rating, projected wins, chance of each seed, and chance to get to each round. Column headings sort the table; each row opens to the rest of its numbers.`}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="v-left od-place-head">
                <span className="sr-only">Place</span>
              </th>
              <SortHeader label="Team" title="Sort by team name" active={sort.key === "team"} descending={sort.descending} onSort={() => press("team")} className="od-team" />
              <th scope="col" className="od-from-640 od-record">
                Record
              </th>
              {columns.slice(0, BEFORE_SEEDS).map(head)}
              <th scope="col" className="od-from-1024 od-range-cell">
                <span className="sr-only">Wins in 8 of 10 simulations</span>
                <span className="od-range" aria-hidden>
                  {axis.ticks.map((wins) => (
                    <em key={wins} style={{ left: `${winsPlace(wins, axis)}%` }}>
                      {wins}
                    </em>
                  ))}
                </span>
              </th>
              <th scope="col" className="od-seeds">
                <span className="sr-only">Chance of each seed</span>
                <span className="od-seeds-short" aria-hidden>
                  Seed
                </span>
                <span className="od-seeds-long" aria-hidden>
                  <em>Seed</em>
                  {SEEDS.map((seed) => (
                    <i key={seed}>{seed}</i>
                  ))}
                </span>
              </th>
              {columns.slice(BEFORE_SEEDS).map(head)}
              <th scope="col" className="v-open-end">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {oddsOrder(rows, query).map((place) => (
              <Row key={place.row.teamId} place={place} columns={columns} sort={sort.key} axis={axis} exact={exact} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
