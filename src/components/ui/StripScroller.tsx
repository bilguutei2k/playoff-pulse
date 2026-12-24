"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronGlyph } from "@/components/layout/Glyphs";

/**
 * The row inside a strip under the masthead. It scrolls sideways when it does not fit, starts
 * with its current item (the one with aria-current) in the middle, and, under a pointer, shows
 * an arrow in the gutter at each end that has more. The server's markup is the row at its start;
 * without script it still scrolls. Used by ScoreStrip, TeamStrip and WeekStrip.
 */
export function StripScroller({ className, arrows = true, children }: { className: string; arrows?: boolean; children: React.ReactNode }) {
  const row = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ start: false, end: false });

  useEffect(() => {
    const list = row.current;
    if (!list) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const hidden = list.scrollWidth - list.clientWidth;
      const start = hidden > 1 && list.scrollLeft > 1;
      const end = hidden > 1 && list.scrollLeft < hidden - 1;
      setMore((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(list);
    list.addEventListener("scroll", schedule, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      list.removeEventListener("scroll", schedule);
    };
  }, []);

  // After every render: a new current item (another day, another game) comes to the middle too.
  // The names of the items decide, so a refresh that only moves a score leaves the row alone.
  const centered = useRef<string | null>(null);
  useEffect(() => {
    const list = row.current;
    const current = list?.querySelector<HTMLElement>("[aria-current]");
    const key = current?.getAttribute("href") ?? null;
    if (!list || centered.current === key) return;
    centered.current = key;
    if (!current) return;
    const offset = current.getBoundingClientRect().left - list.getBoundingClientRect().left + list.scrollLeft;
    list.scrollLeft = offset - (list.clientWidth - current.offsetWidth) / 2;
  });

  const move = (direction: 1 | -1) => {
    const list = row.current;
    if (!list) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: reduce ? "instant" : "smooth" });
  };

  return (
    <>
      <ul ref={row} className={`strip-row ${className}`}>
        {children}
      </ul>
      {/* For a pointer only: the keyboard reaches every item, and focus scrolls it into view. */}
      {arrows && more.start ? (
        <button type="button" tabIndex={-1} aria-hidden="true" className="strip-arrow strip-arrow-start" onClick={() => move(-1)}>
          <ChevronGlyph to="left" />
        </button>
      ) : null}
      {arrows && more.end ? (
        <button type="button" tabIndex={-1} aria-hidden="true" className="strip-arrow strip-arrow-end" onClick={() => move(1)}>
          <ChevronGlyph to="right" />
        </button>
      ) : null}
    </>
  );
}
