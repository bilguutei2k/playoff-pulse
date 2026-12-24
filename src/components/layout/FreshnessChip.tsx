"use client";

import { useSyncExternalStore } from "react";
import { useShownStamp } from "@/components/live/FreshnessGuard";
import type { Delivery } from "@/lib/live-data/published";
import { formatDateTimePt } from "@/lib/utils/dates";
import { formatAgeShort } from "@/lib/utils/format";

const TICK_MS = 30_000;

function subscribe(onTick: () => void): () => void {
  const timer = setInterval(onTick, TICK_MS);
  return () => clearInterval(timer);
}

const tickNow = () => Math.floor(Date.now() / TICK_MS) * TICK_MS;
const noTickOnServer = () => null;

function stampPt(iso: string): string | null {
  return Number.isFinite(Date.parse(iso)) ? formatDateTimePt(iso) : null;
}

/** The words shared by the masthead's line and the menu's: the age, whether it is a warning, and the exact time. */
function useFreshness(iso: string, delivery: Delivery, renderedAt: string | null) {
  const stored = delivery === "stored";
  const tick = useSyncExternalStore(subscribe, tickNow, noTickOnServer);
  const shown = useShownStamp(iso);
  const stamp = shown.stamp ?? iso;
  const fixed = stampPt(stamp);
  const now = tick ?? (renderedAt === null ? NaN : Date.parse(renderedAt));
  const ageMs = now - Date.parse(stamp);
  return {
    stored,
    stamp,
    warn: stored || shown.notice !== null,
    age: Number.isFinite(ageMs) ? formatAgeShort(ageMs) : (fixed ?? "at an unknown time"),
    title: stored
      ? `Live data could not be read. Showing the copy stored with this version of the site${fixed ? `, published ${fixed}` : ""}.`
      : fixed
        ? `Forecast data published ${fixed}`
        : undefined,
  };
}

/**
 * "Updated 4 min ago" in the masthead: the age of the published state this page shows (the
 * page's own stamp when it renders <PageStamp>, else the layout's). The first paint, on the
 * server and in the browser alike, counts the age to `renderedAt`, the time of the response;
 * the browser's clock takes over once the page is live, and the exact time is always in the
 * tooltip. On the freshness guard's verdict (src/lib/view/freshness.ts) the line turns from gray to
 * bold ink with a square before it, so the chip and the notice never disagree.
 *
 * `delivery` is which copy the render showed (src/lib/live-data/published.ts, "Delivery").
 * "stored" means the live data could not be read and the page shows the copy bundled with
 * the deployment, which can be days old; the line then says so and is always a warning.
 * "older" shows no extra words: the age is already that snapshot's own. The model version and
 * policy revision are in the footer. `data-state-stamp` marks the stamp and
 * `data-state-delivery` the copy for the watchdog's page probe (scripts/live/watchdog.mjs),
 * which reads the first one in the served HTML: only this <time> may carry them.
 */
export function FreshnessChip({ iso, delivery, renderedAt }: { iso: string; delivery: Delivery; renderedAt: string }) {
  const { stored, stamp, warn, age, title } = useFreshness(iso, delivery, renderedAt);
  return (
    <p className="mast-age" data-warn={warn ? "" : undefined} title={title}>
      {stored ? "Stored copy, " : null}
      <time dateTime={stamp} data-state-stamp="" data-state-delivery={delivery}>
        {stored ? age : `Updated ${age}`}
      </time>
    </p>
  );
}

/** The same line at the foot of the phone's menu, without the probe's marks. Rendered only in the browser. */
export function FreshnessLine({ iso, delivery }: { iso: string; delivery: Delivery }) {
  const { stored, stamp, warn, age } = useFreshness(iso, delivery, null);
  const exact = stampPt(stamp);
  return (
    <p className="ss-age" data-warn={warn ? "" : undefined}>
      {`${stored ? "Stored copy" : "Updated"}${stored ? "," : ""} ${age}${exact && age !== exact ? `, ${exact}` : ""}`}
    </p>
  );
}
