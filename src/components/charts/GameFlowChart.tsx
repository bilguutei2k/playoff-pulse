/**
 * A game as it went: the chance field, the points of each period, and (on the game page) the
 * score margin. Runs to the window's edges; its words line up with the content column.
 *
 *   <GameFlowChart flow={flow} awayId={game.awayId} homeId={game.homeId} />
 *   <GameFlowChart flow={flow} ... size="lead" action={<SiteLink ...>Full game</SiteLink>} />
 *
 * Place it as a sibling of .pp-container, never inside one, with at least 40px of air above
 * (30 on phones): the clock being pointed at and a note without room on the field stand there.
 * A flow without a chance line (a game without a number before tip) draws the periods and the
 * margin only, and nothing without `margin`.
 * Everything prints on the server; the script only adds pointing. Inside a GameMomentProvider
 * the scoreboard shows the moment pointed at.
 */
import type { CSSProperties, ReactNode } from "react";
import { FlowPointer } from "@/components/charts/FlowPointer";
import { BOX, FIELD_BANDS, fieldLayers, fieldShape, flowEdge, flowSummary, periodLayers, type FieldLayer, type FieldSize, type FieldWord } from "@/lib/view/charts/field";
import { marginCurve, marginSummary, type MarginCurve } from "@/lib/view/charts/margin-curve";
import { packFlow } from "@/lib/view/charts/moment";
import { bandClass, bandVars, mergeLayers, spotStyle } from "@/lib/view/charts/place";
import { chartPair } from "@/lib/view/charts/team";
import { textWidth } from "@/lib/view/charts/text";
import type { GameFlow } from "@/lib/view/game-flow-types";

function Word({ word }: { word: FieldWord }) {
  return (
    <span
      className="v-word"
      style={{ ...spotStyle(word.spot), top: word.top, fontSize: word.size, lineHeight: `${word.line}px`, color: word.ink, fontWeight: word.text === "Even" ? 400 : 700 }}
    >
      {word.text}
    </span>
  );
}

/** The points of each period, under their own stretch of the game. */
function Periods({ layers, rows }: { layers: ReadonlyArray<Pick<FieldLayer, "band" | "periods">>; rows?: CSSProperties }) {
  return (
    <div
      className="v-flow-periods v-bands"
      style={rows}
    >
      {mergeLayers(layers.map(({ band, periods }) => ({ band, periods }))).map(({ band, periods }) => (
        <div key={band.from} className={bandClass(band)}>
          {periods.map((period) => (
            <span key={period.spot.pct} className="v-word" style={spotStyle(period.spot)}>
              {period.name}
              {period.name && period.score ? " " : ""}
              {period.score ? <b>{period.score}</b> : null}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function Margin({ curve }: { curve: MarginCurve }) {
  return (
    <div
      className="v-flow-margin v-bands"
      style={{
        ...bandVars("h", FIELD_BANDS, curve.layers.map((layer) => layer.height)),
        ...bandVars("r", FIELD_BANDS, curve.layers.map((layer) => layer.row)),
      }}
    >
      <div className="v-flow-curve">
        <svg className="v-draw" viewBox={`0 ${-curve.away} ${BOX} ${curve.away + curve.home}`} preserveAspectRatio="none">
          <path d={curve.fill} fill="#ececec" />
          {curve.breaks.map((x) => (
            <line key={x} x1={x} x2={x} y1={-curve.away} y2={curve.home} stroke="#ffffff" strokeWidth={1.5} />
          ))}
          <path d={curve.line} fill="none" stroke="#111111" strokeLinejoin="round" className="v-flow-step" />
        </svg>
        <span className="v-flow-level" style={{ top: `${(curve.away / (curve.away + curve.home)) * 100}%` }} />
      </div>
      {mergeLayers(curve.layers).map(({ band, row, height, labels, tied }) => {
        const type = band.from < 640 ? { fontSize: 13, lineHeight: "17px" } : { fontSize: 15, lineHeight: "20px" };
        return (
          <div key={band.from} className={bandClass(band)}>
            {labels.map((label) => (
              <span key={label.side} className="v-word" style={{ ...spotStyle(label.spot), ...type, top: label.side === "away" ? 1 : row + height + 3 }}>
                <b>{label.text}</b>
                {label.clock ? <span className="v-word-gray">&nbsp; {label.clock}</span> : null}
              </span>
            ))}
            {tied === null ? null : (
              <span className="v-word v-word-gray" style={{ ...type, right: "var(--v-edge)", top: tied }}>
                Tied
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function GameFlowChart({
  flow,
  awayId,
  homeId,
  size = "game",
  margin = size === "game",
  action = null,
  actionLabel = "Full game",
}: {
  flow: GameFlow;
  /** ESPN team IDs. */
  awayId: string;
  homeId: string;
  /** `game`: 150 to 300 px tall. `lead`: 150 to 232, for the game that opens a day. */
  size?: FieldSize;
  /** The score margin under the field. */
  margin?: boolean;
  /** A link at the right end of the period scores, on a line of its own where they leave no room. */
  action?: ReactNode;
  /** The action's words, to know how much room it needs. */
  actionLabel?: string;
}) {
  const pair = chartPair(awayId, homeId);
  if (flow.chance.length === 0) {
    if (!margin || flow.scores.length < 2) return null;
    return (
      <div className="v-chart v-chart-page v-flow" role="group" aria-label="The score, minute by minute" style={{ "--v-edge": flowEdge(flow).css } as CSSProperties}>
        <p className="sr-only">{marginSummary(flow, pair)}</p>
        <div key={flow.gameId} className="v-wipe" aria-hidden>
          <Periods layers={periodLayers(flow)} />
          <Margin curve={marginCurve(flow, pair)} />
        </div>
      </div>
    );
  }
  const shape = fieldShape(flow);
  const layers = fieldLayers(flow, pair, size);
  const curve = margin ? marginCurve(flow, pair) : null;
  const actionWidth = textWidth(actionLabel, 15, 700) + 12;
  return (
    <div
      className="v-chart v-chart-page v-flow"
      role="group"
      aria-label="The game, minute by minute"
      style={{ "--v-edge": flowEdge(flow).css } as CSSProperties}
    >
      <p className="sr-only">{flowSummary(flow, pair)}</p>
      {curve ? <p className="sr-only">{marginSummary(flow, pair)}</p> : null}
      <div key={flow.gameId} className="v-wipe" aria-hidden>
        <div className="v-flow-field v-bands" style={bandVars("h", FIELD_BANDS, layers.map((layer) => layer.height))}>
          <svg className="v-draw" viewBox={`0 0 ${BOX} ${BOX}`} preserveAspectRatio="none">
            <rect width={shape.end} height={BOX} fill={pair.home.color} />
            <path d={shape.away} fill={pair.away.color} />
            {shape.breaks.map((x) => (
              <line key={x} x1={x} x2={x} y1={0} y2={BOX} stroke="#ffffff" strokeWidth={1.5} />
            ))}
            <line x1={0} x2={BOX} y1={BOX / 2} y2={BOX / 2} stroke="#ffffff" strokeWidth={1} />
            <path d={shape.line} fill="none" stroke="#ffffff" strokeLinejoin="round" className="v-flow-line" />
          </svg>
          {mergeLayers(layers.map(({ band, names, even, note }) => ({ band, names, even, note }))).map(({ band, names, even, note }) => (
            <div key={band.from} className={bandClass(band)}>
              {names.map((word) => (
                <Word key={word.text} word={word} />
              ))}
              {even ? <Word word={even} /> : null}
              {note ? (
                <>
                  <span
                    className="v-point-line v-point-line-white"
                    style={{ left: `${note.rule.pct}%`, top: note.rule.top, height: note.rule.height }}
                  />
                  {note.top === null ? (
                    <span className="v-word v-flow-up" style={spotStyle(note.spot)}>
                      <b>{note.title}</b> <span className="v-word-gray">{note.clock}</span>
                    </span>
                  ) : (
                    <span className="v-word" style={{ ...spotStyle(note.spot), top: note.top, color: note.ink, fontSize: 15, lineHeight: "20px" }}>
                      <b>{note.title}</b>
                      <br />
                      {note.clock}
                    </span>
                  )}
                </>
              ) : null}
            </div>
          ))}
          {flow.final ? null : <span className="v-flow-now" style={{ left: `clamp(8px, ${shape.end / 10}%, 100% - 8px)`, top: `${shape.endY / 10}%` }} />}
        </div>
        <Periods
          layers={layers}
          rows={action ? bandVars("r", FIELD_BANDS, layers.map((layer) => (layer.periodRoom >= actionWidth ? 0 : 28))) : undefined}
        />
        {curve ? <Margin curve={curve} /> : null}
      </div>
      <div className="v-bands v-flow-over" style={bandVars("h", FIELD_BANDS, layers.map((layer) => layer.height))}>
        <FlowPointer flow={packFlow(flow)} away={pair.away.name} home={pair.home.name} margin={curve !== null} />
      </div>
      {action ? (
        <div
          className="v-flow-action v-bands"
          style={{
            ...bandVars("h", FIELD_BANDS, layers.map((layer) => layer.height)),
            ...bandVars("r", FIELD_BANDS, layers.map((layer) => (layer.periodRoom >= actionWidth ? 0 : 28))),
          }}
        >
          {action}
        </div>
      ) : null}
    </div>
  );
}
