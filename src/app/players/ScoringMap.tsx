"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { TeamLogo } from "@/components/live/TeamLogo";
import { bandClass } from "@/lib/view/charts/place";
import {
  curveLabels,
  curvePath,
  curvePoints,
  inTheWay,
  layerWidths,
  MAP_SPECS,
  mapScale,
  minutesShare,
  nameLayers,
  nearest,
  shootingTicks,
  shotTicks,
  specFor,
  tagFor,
  ticksUnder,
  xShare,
  yShare,
  type MapRow,
  type MapScale,
} from "@/lib/view/player-map";
import { surname } from "@/lib/view/player-rows";
import { teamColor, teamDisplay } from "@/lib/view/teams";

const percent = (share: number) => `${Math.round(share * 10000) / 100}%`;

/** What a player's minutes add to his dot, 0 to 1; the pixels are the layout's, in v-players.css. */
const grown = (row: MapRow) => Math.round(minutesShare(row.minutes) * 100) / 100;

/** One player's dot, in an svg that fills the plot: its place is a share of that, so it stays round at any width. */
function Dot({ row, scale, className = "ply-dot", color }: { row: MapRow; scale: MapScale; className?: string; color?: string }) {
  return (
    <circle
      cx={percent(xShare(scale, row.trueShots))}
      cy={percent(yShare(scale, row.trueShooting))}
      className={className}
      style={{ "--m": grown(row), ...(color ? { fill: color } : {}) } as React.CSSProperties}
    />
  );
}

/** Everyone's dot. With a filter on, those it finds wear their team's color and come last, on top. */
const Dots = memo(function Dots({ rows, found, scale }: { rows: readonly MapRow[]; found: ReadonlySet<string> | null; scale: MapScale }) {
  const list = found ? [...rows].sort((a, b) => Number(found.has(a.id)) - Number(found.has(b.id))) : rows;
  return (
    <svg className="ply-dots" aria-hidden="true">
      {list.map((row) => (
        <Dot
          key={row.id}
          row={row}
          scale={scale}
          className={found && !found.has(row.id) ? "ply-dot ply-dot-off" : "ply-dot"}
          color={found?.has(row.id) ? teamColor(row.teamId) : undefined}
        />
      ))}
    </svg>
  );
});

/** The curves of equal points per 36 minutes, stretched with the plot. */
const Curves = memo(function Curves({ scale, points }: { scale: MapScale; points: readonly number[] }) {
  return (
    <svg className="ply-curves" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
      {points.map((value) => (
        <path key={value} d={curvePath(scale, value)} />
      ))}
    </svg>
  );
});

/**
 * The scoring map: true shots per 36 minutes across, true shooting up, a dot a player, and
 * white curves through equal points per 36 minutes. A mouse points at the nearest dot and a
 * press chooses it; a tap chooses the nearest player however far; the arrow keys walk from the
 * best scorer down. The whole map prints on the server, names included, for every width; the
 * script only adds pointing and filtering.
 */
export function ScoringMap({
  rows,
  found,
  oneTeam,
  shown,
  aimed,
  onPoint,
  onPick,
  onWalk,
}: {
  /** Everyone with 100 true shots, best scorer first. */
  rows: readonly MapRow[];
  /** Whom a filter finds, by athlete ID; null without one. */
  found: ReadonlySet<string> | null;
  oneTeam: boolean;
  /** The player above the map, when he is on it. */
  shown: MapRow | null;
  /** Somebody points at him or has chosen him: he gets lines to both axes. */
  aimed: boolean;
  onPoint: (id: string | null) => void;
  onPick: (id: string | null) => void;
  /** The arrow keys came to him. */
  onWalk: (id: string) => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  const touch = useRef(false);
  const scale = useMemo(() => mapScale(rows), [rows]);
  const points = useMemo(() => curvePoints(rows), [rows]);
  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);

  useEffect(() => {
    const element = field.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(element.clientWidth));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const nameable = useMemo(() => (found ? rows.filter((row) => found.has(row.id)) : rows), [rows, found]);
  // Until the window is known every band's names are there and CSS shows one; then only that one is.
  const band = width === null ? null : nameBand(width);
  const layers = useMemo(() => nameLayers({ rows, shown: nameable, scale, oneTeam }, band), [rows, nameable, scale, oneTeam, band]);

  const near = (event: React.MouseEvent<HTMLDivElement>, reach: number) => {
    const box = event.currentTarget.getBoundingClientRect();
    return nearest(nameable, scale, box.width, event.clientX - box.left, event.clientY - box.top, reach)?.id ?? null;
  };
  const place = Math.max(0, shown ? nameable.findIndex((row) => row.id === shown.id) : 0);
  const spoken = shown ?? nameable[place];

  return (
    <div className="v-chart">
      <div
        ref={field}
        className="ply-map"
        data-aimed={aimed && shown ? "" : undefined}
        onPointerDown={(event) => {
          touch.current = event.pointerType !== "mouse";
        }}
        onPointerMove={(event) => {
          if (event.pointerType === "mouse") onPoint(near(event, specFor(event.currentTarget.clientWidth).hit));
        }}
        onPointerLeave={() => onPoint(null)}
        onClick={(event) => {
          // The keyboard's slider sends no press worth an answer.
          if ((event.target as Element).tagName === "INPUT") return;
          onPick(near(event, touch.current ? Infinity : specFor(event.currentTarget.clientWidth).hit));
        }}
      >
        <div className="ply-plot">
          <Curves scale={scale} points={points} />
          <Dots rows={rows} found={found} scale={scale} />
          {shown && aimed ? <AimLines row={shown} scale={scale} /> : null}
          {layers.map((layer) => {
            const named = shown !== null && layer.names.some((name) => name.id === shown.id);
            const covered = new Set<string>();
            if (shown && aimed) {
              for (const at of width === null ? layerWidths(layer) : [width]) {
                const tag = named ? null : tagFor(shown, scale, specFor(at));
                for (const id of inTheWay(layer.names, shown, tag, scale, at)) covered.add(id);
              }
            }
            const spec = specFor(Math.max(layer.from, 320));
            return (
              <div key={layer.from} className={width === null ? bandClass(layer) : undefined} aria-hidden>
                {found ? null : (
                  <svg className="ply-dots">
                    {layer.names.map((name) => {
                      const row = byId.get(name.id);
                      return row ? <Dot key={name.id} row={row} scale={scale} className="ply-dot ply-dot-on" /> : null;
                    })}
                  </svg>
                )}
                {layer.names.map((name) =>
                  name.line && !covered.has(name.id) ? (
                    <i
                      key={name.id}
                      className="ply-lead"
                      style={{ left: `${name.x}%`, top: `calc(${name.y}% + ${name.line.dy}px)`, height: name.line.height }}
                    />
                  ) : null,
                )}
                {layer.names.map((name) =>
                  covered.has(name.id) ? null : (
                    <span
                      key={name.id}
                      className="ply-name"
                      style={{ left: `calc(${name.x}% + ${name.dx}px)`, top: `calc(${name.y}% + ${name.dy}px)` }}
                    >
                      {oneTeam ? null : <TeamLogo teamId={name.teamId} size={spec.logo} />}
                      {name.name}
                      {oneTeam ? null : <small>{teamDisplay(name.teamId).code}</small>}
                    </span>
                  ),
                )}
                {shown && aimed && !named ? <Tag row={shown} scale={scale} at={width ?? Math.max(layer.from, 320)} /> : null}
              </div>
            );
          })}
          {shown ? <Aim row={shown} scale={scale} aimed={aimed} /> : null}
        </div>
        <Axes scale={scale} points={points} under={aimed ? shown : null} width={aimed && shown ? width : null} />
        {spoken ? (
          <input
            type="range"
            className="v-point-range"
            min={0}
            max={Math.max(0, nameable.length - 1)}
            value={place}
            aria-label="Players on the map, best scorer first"
            aria-valuetext={`${spoken.name}, ${teamDisplay(spoken.teamId).shortName}, ${spoken.trueShots.toFixed(1)} true shots per 36 minutes, ${spoken.trueShooting.toFixed(1)}% true shooting`}
            onChange={(event) => {
              const row = nameable[Number(event.target.value)];
              if (row) onWalk(row.id);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") onPick(null);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

/** Any width of the band stands for it, so the names are settled again only when the band changes. */
function nameBand(width: number): number {
  return [1930, 1600, 1280, 1024, 640, 480, 375].find((start) => width >= start) ?? 320;
}

const aimStyle = (row: MapRow, scale: MapScale) =>
  ({ "--m": grown(row), "--x": percent(xShare(scale, row.trueShots)), "--y": percent(yShare(scale, row.trueShooting)) }) as React.CSSProperties;

/** Lines from the player aimed at to both axes, behind the names. */
function AimLines({ row, scale }: { row: MapRow; scale: MapScale }) {
  return (
    <div aria-hidden style={aimStyle(row, scale)}>
      <i className="ply-aim-across" />
      <i className="ply-aim-down" />
    </div>
  );
}

/** The player shown: a black dot in a ring and, while he is aimed at, his two figures on the axes. */
function Aim({ row, scale, aimed }: { row: MapRow; scale: MapScale; aimed: boolean }) {
  return (
    <div aria-hidden style={aimStyle(row, scale)}>
      <svg className="ply-dots">
        <Dot row={row} scale={scale} className="ply-dot ply-dot-on" />
        <Dot row={row} scale={scale} className="ply-ring" />
      </svg>
      {aimed ? (
        <>
          <span className="ply-tag ply-tag-left">{row.trueShooting.toFixed(1)}%</span>
          <span className="ply-tag ply-tag-foot">{row.trueShots.toFixed(1)}</span>
        </>
      ) : null}
    </div>
  );
}

/** His name over the dot, where no name stands beside it. */
function Tag({ row, scale, at }: { row: MapRow; scale: MapScale; at: number }) {
  const spec = specFor(at);
  const tag = tagFor(row, scale, spec);
  // Whole inside the map: in the plot's terms its left edge is -left and its right one the width plus right.
  return (
    <span
      className="ply-tag"
      style={{
        left: `clamp(${4 - spec.left}px, calc(${percent(xShare(scale, row.trueShots))} - ${tag.width / 2}px), calc(100% + ${spec.right - tag.width - 4}px))`,
        top: `calc(${percent(yShare(scale, row.trueShooting))} + ${tag.dy}px)`,
      }}
    >
      {surname(row.name)}
    </span>
  );
}

/**
 * What the map's edges say: true shooting at the left, true shots along the bottom, the curves'
 * points along the top. A figure under one of the tags of the player aimed at (`under`) steps out.
 */
const Axes = memo(function Axes({
  scale,
  points,
  under,
  width,
}: {
  scale: MapScale;
  points: readonly number[];
  under: MapRow | null;
  /** The map's; null until it is known, and until then a wide one stands for it. */
  width: number | null;
}) {
  const hidden = under ? ticksUnder(under, scale, width ?? 1440).shots : [];
  return (
    <div aria-hidden className="ply-plot">
      {shotTicks(scale).map((value) =>
        hidden.includes(value) ? null : (
          <span key={value} className="ply-tick ply-tick-shots" style={{ left: percent(xShare(scale, value)) }}>
            {value}
          </span>
        ),
      )}
      {MAP_SPECS.map((spec, index) => {
        const below = MAP_SPECS[index + 1]?.from as 640 | 1024 | 1280 | undefined;
        const covered = under ? ticksUnder(under, scale, Math.max(spec.from, 320)).shooting : [];
        return (
          <div key={spec.from} className={bandClass({ from: spec.from, below: below ?? null })}>
            {shootingTicks(scale, spec).map((value) =>
              covered.includes(value) ? null : (
                <span key={value} className="ply-tick ply-tick-shooting" style={{ top: percent(yShare(scale, value)) }}>
                  {value}%
                </span>
              ),
            )}
            {curveLabels(scale, spec, points).map((label) => (
              <span key={label.points} className="ply-iso" style={{ left: `${label.x}%` }}>
                <b>{label.points}</b>
                {label.unit ? <span>{label.unit}</span> : null}
              </span>
            ))}
          </div>
        );
      })}
    </div>
  );
});
