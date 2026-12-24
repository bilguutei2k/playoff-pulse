"use client";

/**
 * Pointing at a day on a chart over time. `DayProvider` holds the day; `DayRail` covers the
 * plot and draws the line, the day's tag and (with `dots`) the value; `DayValue` anywhere
 * inside prints one series at the day pointed at, and the last day's at rest.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { markAt, tipStyle, usePointing } from "@/components/charts/usePointing";
import { formatShortDay } from "@/lib/utils/dates";
import { formatChance } from "@/lib/utils/format";

type Shared = { day: number | null; setDay: (day: number | null) => void };
const DayContext = createContext<Shared | null>(null);

export function DayProvider({ children }: { children: ReactNode }) {
  const [day, setDay] = useState<number | null>(null);
  const shared = useMemo(() => ({ day, setDay }), [day]);
  return <DayContext.Provider value={shared}>{children}</DayContext.Provider>;
}

/** Index of the date pointed at, or null. */
export function usePointedDay(): number | null {
  return useContext(DayContext)?.day ?? null;
}

export function DayValue({ values }: { values: readonly number[] }) {
  const day = usePointedDay();
  return <>{formatChance(values[Math.min(day ?? values.length - 1, values.length - 1)])}</>;
}

export function DayRail({
  dates,
  shares,
  label,
  line = "ink",
  values,
  say,
}: {
  dates: readonly string[];
  /** Each date's place, 0 to 1. */
  shares: readonly number[];
  /** What the slider moves through, for a screen reader. */
  label: string;
  line?: "ink" | "white";
  /** One series: adds a dot on its line and its value to the tag. */
  values?: readonly number[];
  /** What a screen reader hears after the day, one entry a date. */
  say?: readonly string[];
}) {
  const shared = useContext(DayContext);
  const [own, setOwn] = useState<number | null>(null);
  const [day, setDay] = shared ? [shared.day, shared.setDay] : [own, setOwn];
  const nearest = (share: number) => {
    let best = 0;
    shares.forEach((value, i) => {
      if (Math.abs(value - share) < Math.abs(shares[best] - share)) best = i;
    });
    return best;
  };
  const handlers = usePointing(day !== null, (share) => setDay(share === null ? null : nearest(share)));
  const last = dates.length - 1;
  const shown = Math.min(day ?? last, last);
  const text = `${formatShortDay(dates[shown])}${values ? `, ${formatChance(values[shown])}` : ""}`;
  const at = shares.length === 1 ? 1 : shares[shown];
  return (
    <div className="v-point" {...handlers}>
      <input
        className="v-point-range"
        type="range"
        min={0}
        max={last}
        step={1}
        value={shown}
        aria-label={label}
        aria-valuetext={say ? `${text}: ${say[shown]}` : text}
        onChange={(event) => setDay(Number(event.target.value))}
        onBlur={() => setDay(null)}
      />
      {day === null ? null : (
        <>
          <span className={`v-point-line ${line === "white" ? "v-point-line-white" : ""}`} style={{ left: markAt(at, 1), top: 0, bottom: 0 }} />
          {values ? <span className="v-point-dot" style={{ left: markAt(at, 7), top: `${(1 - values[shown]) * 100}%` }} /> : null}
          <span className="v-point-tip" style={tipStyle(at, 0.1)}>
            {text}
          </span>
        </>
      )}
    </div>
  );
}
