"use client";

/**
 * The season day by day as lines: playoff odds, title odds or projected wins. The likeliest
 * champions have their colors and a label at the end, and so does the team the reader keeps
 * (here from the list, or in the road to the title above); everyone else is a gray line. Point
 * at a day and the labels show that day's numbers; point at a label and its line comes forward.
 * The measure and the team live in the address.
 */
import { useState } from "react";
import { ODDS_DEFAULT, parseOddsQuery, serializeOddsQuery, type ChartMeasure, type OddsQuery } from "@/app/odds/query";
import { DayProvider, DayRail, usePointedDay } from "@/components/charts/DayPointer";
import { TeamLink } from "@/components/live/TeamLink";
import { useQueryState } from "@/components/live/useQueryState";
import { Note } from "@/components/ui/Note";
import { SectionHead } from "@/components/ui/SectionHead";
import { Tabs } from "@/components/ui/Tabs";
import { formatShortDay } from "@/lib/utils/dates";
import { formatChance } from "@/lib/utils/format";
import { dayShares } from "@/lib/view/charts/days";
import { lineEnds, linePath, lineScale, lineStyles } from "@/lib/view/charts/lines";
import { unpackTeam, type PackedSeries } from "@/lib/view/odds-chart";
import { teamDisplay } from "@/lib/view/teams";

const MEASURES: Record<ChartMeasure, { tab: string; title: string }> = {
  makePlayoffs: { tab: "Playoffs", title: "Playoff odds" },
  champion: { tab: "Title", title: "Title odds, team by team" },
  projectedWins: { tab: "Wins", title: "Projected wins" },
};
/** The plot's height and a label's row, in px; `.od-lines` in v-odds.css has the same height. */
const HEIGHT = 380;
const ROW = 32;

const printed = (value: number, measure: ChartMeasure) => (measure === "projectedWins" ? value.toFixed(1) : formatChance(value));

function DayFigure({ values, measure }: { values: readonly number[]; measure: ChartMeasure }) {
  const day = usePointedDay();
  return <>{printed(values[Math.min(day ?? values.length - 1, values.length - 1)], measure)}</>;
}

export function OddsLines({
  data,
  leaders,
  since,
  initial = ODDS_DEFAULT,
}: {
  /** The measures the published history holds. */
  data: Partial<Record<ChartMeasure, PackedSeries>>;
  /** Today's likeliest champions, likeliest first: the lines in color. */
  leaders: string[];
  /** "October": when the history starts. */
  since: string | null;
  initial?: OddsQuery;
}) {
  const [query, setQuery] = useQueryState(initial, parseOddsQuery, serializeOddsQuery);
  /** The team whose label is pointed at. */
  const [active, setActive] = useState<string | null>(null);
  const available = (Object.keys(MEASURES) as ChartMeasure[]).filter((key) => (data[key]?.dates.length ?? 0) > 0);
  const measure = available.includes(query.chart.measure) ? query.chart.measure : available[0];
  const series = measure ? data[measure] : undefined;
  if (!measure || !series) return null;

  const { dates } = series;
  const picked = query.chart.team !== null && series.teams[query.chart.team] ? query.chart.team : null;
  const colored = picked !== null && !leaders.includes(picked) ? [...leaders, picked] : leaders;
  const styles = lineStyles(colored);
  const all = Object.keys(series.teams);
  const values = new Map(all.map((teamId) => [teamId, unpackTeam(series, teamId, measure)]));
  const own = (teamId: string) => values.get(teamId) as number[];
  const last = dates.length - 1;
  const { max, ticks } = lineScale(Math.max(0, ...[...values.values()].flat()), measure === "projectedWins" ? "wins" : "chance");
  const ends = lineEnds(colored.map((teamId) => ({ teamId, value: own(teamId)[last] })), max, HEIGHT, ROW);
  const say = dates.map((_, day) => ends.map(({ teamId }) => `${teamDisplay(teamId).shortName} ${printed(own(teamId)[day], measure)}`).join(", "));
  const names = all.map((teamId) => ({ teamId, name: teamDisplay(teamId).shortName })).sort((a, b) => a.name.localeCompare(b.name));
  const heavy = active ?? picked;
  const drawn = [...colored].reverse().sort((a, b) => Number(a === heavy) - Number(b === heavy));

  return (
    <>
      <SectionHead
        id="history-title"
        title={measure === "champion" || !since ? MEASURES[measure].title : `${MEASURES[measure].title} since ${since}`}
        note={
          <label className="v-pick od-pick">
            <span aria-hidden>{picked ? `with the ${teamDisplay(picked).shortName}` : "add a team"}</span>
            <svg width="13" height="8" viewBox="0 0 22 14" aria-hidden="true">
              <path d="M2 2L11 11L20 2" fill="none" stroke="currentColor" strokeWidth="4" />
            </svg>
            <select
              aria-label="Add a team"
              value={picked ?? ""}
              onChange={(event) => setQuery({ ...query, chart: { ...query.chart, team: event.target.value || null } }, "replace")}
            >
              <option value="">{`The ${leaders.length} likeliest champions`}</option>
              {names.map(({ teamId, name }) => (
                <option key={teamId} value={teamId}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        }
        right={
          available.length > 1 ? (
            <Tabs
              label="What the lines show"
              current={measure}
              items={available.map((key) => ({
                key,
                label: MEASURES[key].tab,
                href: `/odds${serializeOddsQuery({ ...query, chart: { ...query.chart, measure: key } })}#history-title`,
              }))}
              onSelect={(next) => setQuery({ ...query, chart: { ...query.chart, measure: next } }, "replace")}
            />
          ) : undefined
        }
      />
      <DayProvider key={measure}>
        <div className="od-lines" role="group" aria-label={`${MEASURES[measure].title}, day by day`}>
          <div className="od-lines-in">
            <div className="od-lines-plot">
              {ticks.map((tick) => (
                <span key={tick} aria-hidden className="od-tick" style={{ top: `${(1 - tick / max) * 100}%` }}>
                  <span>{measure === "projectedWins" ? tick : `${Math.round(tick * 100)}%`}</span>
                </span>
              ))}
              <svg className="od-lines-draw" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden>
                {all
                  .filter((teamId) => !colored.includes(teamId))
                  .map((teamId) => (
                    <path key={teamId} d={linePath(own(teamId), dates, max)} stroke="var(--color-line)" strokeWidth={1.25} />
                  ))}
                {drawn.map((teamId) => (
                  <path
                    key={teamId}
                    d={linePath(own(teamId), dates, max)}
                    stroke={styles[teamId].color}
                    strokeWidth={teamId === heavy ? 4.5 : 2.5}
                    strokeDasharray={styles[teamId].dash ?? undefined}
                  />
                ))}
              </svg>
              {dates.length > 1 ? <DayRail dates={dates} shares={dayShares(dates)} label="Day" say={say} /> : null}
            </div>
            <svg className="od-lines-leaders" width={18} height={HEIGHT} viewBox={`0 0 18 ${HEIGHT}`} aria-hidden>
              {ends.map(({ teamId, from, to }) => (
                <path key={teamId} d={`M0 ${from.toFixed(1)}L18 ${to.toFixed(1)}`} stroke="var(--color-ink)" />
              ))}
            </svg>
            <ul className="od-lines-ends">
              {ends.map(({ teamId, to }) => (
                <li
                  key={teamId}
                  style={{ top: to }}
                  onPointerEnter={() => setActive(teamId)}
                  onPointerLeave={() => setActive(null)}
                  onFocus={() => setActive(teamId)}
                  onBlur={() => setActive(null)}
                >
                  <svg className="od-swatch" width={16} height={4} viewBox="0 0 16 4" aria-hidden>
                    <path d="M0 2H16" stroke={styles[teamId].color} strokeWidth={4} strokeDasharray={styles[teamId].dash ? "5 3" : undefined} />
                  </svg>
                  <TeamLink teamId={teamId} form={{ base: "code", sm: "short" }} logo={20} strong />
                  <b>
                    <DayFigure values={own(teamId)} measure={measure} />
                  </b>
                </li>
              ))}
            </ul>
          </div>
          <div className="od-lines-days" aria-hidden>
            <span>{formatShortDay(dates[0])}</span>
            {last > 0 ? <span>{formatShortDay(dates[last])}</span> : null}
          </div>
        </div>
      </DayProvider>
      <Note>
        {`Each day's last published season odds${measure === "projectedWins" ? ", here the average of the final wins" : ""}. In color: today's likeliest champions${
          picked ? ` and the ${teamDisplay(picked).shortName}` : ""
        }${ends.some(({ teamId }) => styles[teamId].dash) ? ", dashed where two colors are close" : ""}; the other teams are gray.${
          dates.length < 2 ? " The lines grow by a day each day." : ""
        } Midseason odds are not claimed to be well calibrated.`}
      </Note>
    </>
  );
}
