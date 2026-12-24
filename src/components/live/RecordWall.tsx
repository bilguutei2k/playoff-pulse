import { SiteLink } from "@/components/layout/SiteLink";
import { RecordWallTip } from "@/components/live/RecordWallTip";
import {
  WALL_DAYS,
  chanceAcross,
  dayLabel,
  wallFlags,
  type ChanceColumn,
  type TileState,
  type WallDay,
  type WallStep,
  type WallTile,
  type WallWindow,
} from "@/lib/view/record-wall";
import { gameHref } from "@/lib/view/routes";

/**
 * The wall of tiles on /record: the sealed number of every game as one tile that leads to it. Solid,
 * the favorite won; hollow, it lost; light, no result yet. From 1024px the tiles stand in ten
 * columns on one line; below that each column is a row. All of it prints on the server and
 * scales by its own width (v-record.css); RecordWallTip only adds the words on pointing.
 */

const TILE_CLASS: Record<TileState, string> = {
  won: "re-t",
  lost: "re-t re-t-lost",
  even: "re-t re-t-even",
  pending: "re-t re-t-wait",
  missed: "re-t re-t-missed",
};

function Tiles({ tiles }: { tiles: readonly WallTile[] }) {
  return (
    <div className="re-tiles">
      {tiles.map((tile) => (
        <SiteLink
          key={tile.gameId}
          href={gameHref(tile.gameId)}
          aria-label={tile.label}
          className={tile.flags.length > 0 ? `${TILE_CLASS[tile.state]} re-t-flag` : TILE_CLASS[tile.state]}
        >
          {tile.percent ?? "×"}
        </SiteLink>
      ))}
    </div>
  );
}

/** Ten days, oldest first, as they were sealed. */
export function DayWall({ window }: { window: WallWindow<WallDay> }) {
  const { days, latest } = window;
  const months = new Set(days.map((day) => day.etDate.slice(0, 7)));
  // The month prints when the shown days are in two of them, or are not the newest.
  const withMonth = months.size > 1 || !latest;
  const rows = Math.max(1, ...days.map((day) => Math.ceil(day.tiles.length / 2)));
  return (
    <RecordWallTip>
      <ol className="re-wall re-wall-day" style={{ "--rows": rows, "--across": 2 } as React.CSSProperties}>
        {days.map((day) => {
          const { weekday, date } = dayLabel(day.etDate, withMonth);
          return (
            <li key={day.etDate} className="re-col">
              <p className="re-foot">
                <b aria-hidden>{day.headline}</b>
                <span className="sr-only">{`${day.spoken}, `}</span>
                <span>
                  {withMonth ? (
                    <>
                      <span className="re-weekday">{weekday}</span>
                      {date}
                    </>
                  ) : (
                    `${weekday}${date}`
                  )}
                </span>
                {day.extra?.split(", ").map((part) => <em key={part}>{part}</em>)}
              </p>
              <Tiles tiles={day.tiles} />
            </li>
          );
        })}
      </ol>
    </RecordWallTip>
  );
}

/** All of them by the favorite's chance, with a mark where the solid tiles should end. */
export function ChanceWall({ columns }: { columns: readonly ChanceColumn[] }) {
  const across = chanceAcross(columns);
  const rows = Math.max(1, ...columns.map((column) => Math.ceil(column.games / across)));
  return (
    <RecordWallTip>
      <ol
        className={across > 4 ? "re-wall re-wall-chance re-wall-fine" : "re-wall re-wall-chance"}
        style={{ "--rows": rows, "--across": across } as React.CSSProperties}
      >
        {columns.map((column) => (
          <li key={column.range} className="re-col">
            <p className="re-foot">
              <b aria-hidden>{column.games === 0 ? "None" : `${column.won} of ${column.games}`}</b>
              <span className="sr-only">
                {column.games === 0 ? "No favorites" : `Favorites won ${column.won} of ${column.games}`}
                {", "}
              </span>
              {column.games === 0 ? null : <span>{`${Math.round(column.expected)} expected`}</span>}
              <em>{column.range}</em>
            </p>
            <Tiles tiles={column.tiles} />
            {column.games > 0 ? <i aria-hidden className="re-mark" style={{ "--full": column.expected / across } as React.CSSProperties} /> : null}
          </li>
        ))}
      </ol>
    </RecordWallTip>
  );
}

/** What the wall's looks mean, only those it shows. */
export function WallKey({ tiles, pending }: { tiles: readonly WallTile[]; pending: string | null }) {
  const has = (state: TileState) => tiles.some((tile) => tile.state === state);
  const flags = wallFlags(tiles);
  const items: Array<[string, string]> = [
    ["", "Won"],
    ["re-t-lost", "Lost"],
    ...(has("even") ? ([["re-t-even", "Even, no favorite"]] as Array<[string, string]>) : []),
    ...(pending ? ([["re-t-wait", pending]] as Array<[string, string]>) : []),
    ...(has("missed") ? ([["re-t-missed", "Missed, no seal"]] as Array<[string, string]>) : []),
    ...(flags.length > 0 ? ([["re-t-flag", `${flags[0][0].toUpperCase()}${flags.join(" or ").slice(1)}`]] as Array<[string, string]>) : []),
  ];
  return (
    <ul className="v-key" aria-label="Key">
      {items.map(([look, label]) => (
        <li key={label}>
          <i aria-hidden className={`v-swatch re-swatch ${look}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}

function Step({ step, href, side }: { step: WallStep; href: (from: string | null) => string; side: "earlier" | "later" }) {
  return (
    <SiteLink href={href(step.from)} scroll={false} className="v-link re-step">
      <span className="sr-only">{side === "earlier" ? "Earlier days: " : "Later days: "}</span>
      {side === "earlier" ? <span aria-hidden>← </span> : null}
      {step.label}
      {side === "later" ? <span aria-hidden> →</span> : null}
    </SiteLink>
  );
}

/** The way to the other days: ten back, ten forward, and each month's first once there are many. */
export function WallNav({ window, href, label }: { window: WallWindow<{ etDate: string }>; href: (from: string | null) => string; label: string }) {
  const { earlier, later, months } = window;
  if (!earlier && !later) return null;
  return (
    <nav aria-label={label} className="re-nav">
      <span>{earlier ? <Step step={earlier} href={href} side="earlier" /> : null}</span>
      {months.length > 1 ? (
        <span className="re-months">
          {months.map((month) => (
            <SiteLink key={month.label} href={href(month.from)} scroll={false} aria-current={month.current ? "true" : undefined}>
              {month.label}
            </SiteLink>
          ))}
        </span>
      ) : null}
      <span>{later ? <Step step={later} href={href} side="later" /> : null}</span>
    </nav>
  );
}

/** "Every game, as sealed": how many days there are when the wall cannot show them all. */
export function wallNote(window: WallWindow<{ etDate: string }>, totalDays: number): string {
  return totalDays <= WALL_DAYS ? "By day, as it was sealed" : `By day, ${window.range}`;
}
