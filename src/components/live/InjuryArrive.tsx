"use client";

import { useEffect } from "react";

/**
 * Brings the row a link asked for into view ("/injuries?team=DET" from a game or a team page).
 * The server has already opened it. Only on arrival by a link: Back and a reload keep the
 * reader's own place, and an address with a # goes where that says.
 */
export function InjuryArrive({ row }: { row: string }) {
  useEffect(() => {
    if (window.location.hash || window.scrollY > 0) return;
    const [load] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    // The document itself was reloaded or restored: the browser puts the reader back.
    if (load && load.type !== "navigate" && load.name === window.location.href) return;
    document.getElementById(row)?.scrollIntoView({ block: "start", behavior: "instant" });
    // Once, for the row of this arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
