/**
 * One team's chance over time, 0 to 100 percent, to the window's edges: the more color, the
 * better the chance. Its high and low are named; point at a day for that day's chance.
 *
 *   <ChanceArea teamId={id} what="Chance to make the playoffs" points={history.map(({ date, makePlayoffs }) => ({ date, value: makePlayoffs }))} />
 *
 * Place it as a sibling of .pp-container. Nothing prints without a point.
 */
import { DayRail } from "@/components/charts/DayPointer";
import { AREA_BANDS, areaChart, areaSummary, type ChancePointOfDay } from "@/lib/view/charts/area";
import { bandClass, bandVars, mergeLayers, spotStyle } from "@/lib/view/charts/place";
import { soloTeam } from "@/lib/view/charts/team";

export function ChanceArea({ teamId, points, what }: { teamId: string; points: readonly ChancePointOfDay[]; what: string }) {
  const team = soloTeam(teamId);
  const chart = areaChart(points, team.ink);
  if (!chart) return null;
  const { dates, shares, values, runs, layers } = chart;
  return (
    <div className="v-chart v-chart-page" role="group" aria-label={`${what}, day by day`}>
      <p className="sr-only">{areaSummary(points, what)}</p>
      <div className="v-area v-bands" style={bandVars("h", AREA_BANDS, layers.map((layer) => layer.height))}>
        <div key={teamId} className="v-area-color v-wipe" aria-hidden>
          <div className="v-area-in">
            <svg className="v-draw" viewBox="0 0 1000 1000" preserveAspectRatio="none">
              {runs.map((run) => (
                <g key={run.from}>
                  <rect x={run.from} width={run.to - run.from} height={1000} fill="#ececec" />
                  <path d={run.line} fill="none" stroke="#ffffff" strokeLinejoin="round" className="v-area-line" />
                  <path d={run.fill} fill={team.color} />
                </g>
              ))}
            </svg>
          </div>
          <span className="v-area-half" />
        </div>
        <div className="v-area-in" aria-hidden>
          {mergeLayers(layers.map(({ band, words, middle, size, line }) => ({ band, words, middle, size, line }))).map(({ band, words, middle, size, line }) => (
            <div key={band.from} className={bandClass(band)} style={{ fontSize: size, lineHeight: `${line}px` }}>
              {words.map((word) => (
                <span key={word.day} className="v-word" style={{ ...spotStyle(word.spot), top: word.top, color: word.ink }}>
                  <b>{word.value}</b> {word.day}
                </span>
              ))}
              {middle ? (
                <span className="v-word" style={{ right: 0, top: middle.top, color: middle.ink }}>
                  50%
                </span>
              ) : null}
            </div>
          ))}
        </div>
        {dates.length > 1 ? (
          <div className="v-area-in">
            <DayRail dates={dates} shares={shares} label="Day" values={values} />
          </div>
        ) : null}
      </div>
      <div className="v-days" style={{ "--rib-left": "var(--v-edge)", "--rib-right": "var(--v-edge)" } as React.CSSProperties}>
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
  );
}
