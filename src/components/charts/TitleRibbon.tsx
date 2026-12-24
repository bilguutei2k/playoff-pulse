/**
 * The title race: 100 percent stacked by team, day by day. The eight leaders wear their
 * colors, everyone else is one gray band. Point at a day and every number is that day's.
 *
 *   <TitleRibbon series={oddsChartData(history, odds).champion} />                 in a column
 *   <TitleRibbon series={...} place="page" />     from the window's left edge, with day names
 *
 * Nothing prints when the series has no date.
 */
import { DayProvider, DayRail, DayValue } from "@/components/charts/DayPointer";
import { TeamLink } from "@/components/live/TeamLink";
import { formatChance } from "@/lib/utils/format";
import { bandClass, bandVars, mergeLayers, spotStyle } from "@/lib/view/charts/place";
import { ribbonChart, type RibbonPlace } from "@/lib/view/charts/ribbon";
import type { ChartSeries } from "@/lib/view/odds-chart";

export function TitleRibbon({
  series,
  place = "column",
  teams = 8,
  label = "Title odds",
}: {
  series: ChartSeries;
  place?: RibbonPlace;
  /** The most teams drawn in color. */
  teams?: number;
  /** What the shares are, for a screen reader. */
  label?: string;
}) {
  const chart = ribbonChart(series, { place, teams });
  if (!chart) return null;
  const { dates, shares, bands: list, layers } = chart;
  const page = place === "page";
  const layerBands = layers.map((layer) => layer.band);
  const logo = page ? 30 : 26;
  const last = dates.length - 1;
  const say = dates.map((_, day) =>
    list
      .slice(0, 3)
      .map((band) => `${band.name} ${formatChance(band.values[day])}`)
      .join(", "),
  );
  return (
    <DayProvider>
      <div className={`v-chart ${page ? "v-chart-page" : ""}`} role="group" aria-label={`${label}, day by day`}>
        <div className={page ? "v-rib v-rib-page" : "v-rib"}>
          <div className="v-rib-plot v-bands" style={bandVars("h", layerBands, layers.map((layer) => layer.height))}>
            <div className="v-rib-color" aria-hidden>
              <div className="v-rib-days">
                <svg className="v-draw" viewBox="0 0 1000 1000" preserveAspectRatio="none">
                  {list.map((band) => (
                    <path
                      key={band.teamId ?? "rest"}
                      d={band.path}
                      fill={band.color}
                      stroke="#ffffff"
                      strokeWidth={page ? 2.5 : 2}
                      strokeLinejoin="round"
                    />
                  ))}
                </svg>
              </div>
            </div>
            {layers.map(({ band, height, leader, ends, starts }) => (
              <div key={band.from} className={bandClass(band)} aria-hidden>
                <svg className="v-rib-leaders" width={leader} height={height} viewBox={`0 0 ${leader} ${height}`}>
                  {ends.map(({ from, to }, i) => (
                    <path key={i} d={`M0 ${from.toFixed(1)}L${leader} ${to.toFixed(1)}`} stroke="#111111" strokeWidth={1} />
                  ))}
                </svg>
                {starts.map(({ index, top }) => (
                  <b key={index} className="v-word v-rib-start" style={{ top, color: list[index].ink }}>
                    {formatChance(list[index].values[0])}
                  </b>
                ))}
              </div>
            ))}
            {list.map((band, i) => {
              const tops = bandVars("t", layerBands, layers.map((layer) => layer.ends[i].to));
              return band.teamId ? (
                <div key={band.teamId} className="v-rib-label v-bands" style={tops}>
                  <span className="v-below-480">
                    <TeamLink teamId={band.teamId} form="code" logo={22} />
                  </span>
                  <span className={page ? "v-from-480 v-below-640" : "v-from-480"}>
                    <TeamLink teamId={band.teamId} form={page ? "code" : "short"} logo={logo} />
                  </span>
                  {page ? (
                    <span className="v-from-640">
                      <TeamLink teamId={band.teamId} form="short" logo={logo} />
                    </span>
                  ) : null}
                  <b>
                    <DayValue values={band.values} />
                  </b>
                </div>
              ) : (
                <div key="rest" className="v-rib-label v-rib-rest v-bands" style={tops}>
                  <span>
                    <span className={page ? "v-from-640" : undefined}>{band.name}</span>
                    {page ? <span className="v-below-640">Others</span> : null}
                  </span>
                  <b>
                    <DayValue values={band.values} />
                  </b>
                </div>
              );
            })}
            {last > 0 ? (
              <div className="v-rib-days">
                <DayRail dates={dates} shares={shares} label="Day" line="white" say={say} />
              </div>
            ) : null}
          </div>
          <div className="v-days">
            {mergeLayers(layers.map(({ band, days }) => ({ band, days }))).map(({ band, days }) => (
              <div key={band.from} className={`v-days-in ${bandClass(band)}`}>
                {days.map((day) => (
                  <span key={day.text} className="v-word" style={spotStyle(day.spot)}>
                    {day.text}
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </DayProvider>
  );
}
