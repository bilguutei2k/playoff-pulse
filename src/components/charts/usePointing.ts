"use client";

import { useEffect, useRef, type PointerEvent } from "react";

/**
 * Pointing at a chart that spans its element's width. `point` gets a share from 0 to 1, or
 * null when it ends: a mouse ends it by leaving, a finger by tapping somewhere else (so the
 * numbers stay to be read), either by Escape. A finger that starts to scroll the page never
 * gets as far as pointing for long: the browser cancels it.
 */
export function usePointing(active: boolean, point: (share: number | null) => void) {
  const area = useRef<HTMLDivElement>(null);
  const latest = useRef(point);
  useEffect(() => {
    latest.current = point;
  });

  useEffect(() => {
    if (!active) return;
    const away = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== "mouse" && !area.current?.contains(event.target as Node)) latest.current(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") latest.current(null);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [active]);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) point(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)));
  };
  return {
    ref: area,
    onPointerDown: move,
    onPointerMove: move,
    onPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse") point(null);
    },
    onPointerCancel: () => point(null),
  };
}

/** Where a tip above the chart hangs: centered on its spot, turned inward near the ends. */
export function tipStyle(share: number, near = 0.06) {
  return { left: `${share * 100}%`, transform: share > 1 - near ? "translateX(-100%)" : share < near ? "none" : "translateX(-50%)" };
}

/** A mark's place on its spot, but whole at both ends: half a dot past the window's edge would let the page scroll sideways. */
export const markAt = (share: number, half: number) => `clamp(${half}px, ${share * 100}%, 100% - ${half}px)`;
