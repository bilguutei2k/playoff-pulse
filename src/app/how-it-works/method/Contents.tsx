"use client";

import { useEffect, useRef, useState } from "react";

type Entry = { id: string; title: string };

/** The section being read: the last whose top has passed a line a third of the way down the window. */
function useCurrentSection(sections: readonly Entry[]): string | null {
  const [current, setCurrent] = useState<string | null>(null);

  useEffect(() => {
    const targets = sections
      .map((section) => document.getElementById(section.id))
      .filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0) return;
    let frame = 0;
    const pick = () => {
      frame = 0;
      const line = Math.max(160, window.innerHeight / 3);
      let active: string | null = null;
      for (const el of targets) {
        if (el.getBoundingClientRect().top <= line) active = el.id;
      }
      setCurrent(active);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(pick);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [sections]);

  return current;
}

/**
 * The method's contents: from 1024 px a list that stays beside the text, below that a bar that
 * stays at the window's top and opens the same list. Plain anchors in a native <details>, so
 * both work without script; script marks the section being read, and closes the bar's list on a
 * choice, on Escape and on a tap outside. Both are children of .hw-method, which they stick to.
 */
export function Contents({ sections }: { sections: readonly Entry[] }) {
  const current = useCurrentSection(sections);
  const bar = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const box = bar.current;
      if (box?.open && event.target instanceof Node && !box.contains(event.target)) box.open = false;
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  const list = (
    <ul>
      {sections.map((section) => (
        <li key={section.id}>
          <a
            href={`#${section.id}`}
            aria-current={section.id === current ? "location" : undefined}
            onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
          >
            {section.title}
          </a>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <details
        ref={bar}
        className="hw-bar"
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !bar.current?.open) return;
          bar.current.open = false;
          bar.current.querySelector("summary")?.focus();
        }}
      >
        <summary>
          <b>Contents</b>
          <span>{sections.find((section) => section.id === current)?.title}</span>
          <i aria-hidden className="v-plus" />
        </summary>
        <nav aria-label="Contents">{list}</nav>
      </details>
      <nav aria-label="Contents" className="hw-toc">
        <p>Contents</p>
        {list}
      </nav>
    </>
  );
}
