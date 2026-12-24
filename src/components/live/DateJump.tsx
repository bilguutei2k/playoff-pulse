"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CalendarGlyph } from "@/components/layout/Glyphs";
import { signalNavigationStart } from "@/components/layout/NavProgress";
import { dayHref, jumpDate } from "@/lib/view/day-nav";

/**
 * Set just before the control navigates, so the control on the next page (a new
 * instance when the route changes between "/games" and "/games/...") takes focus back.
 */
let refocusAfterJump = false;

/**
 * The week strip's way to any other date: the browser's own date control, bounded to the stored
 * season, over a drawing of a calendar, so a press opens the system's picker. Under a pointer
 * the field itself shows while it has focus, so a typed date can be seen. ET remains the only
 * date shown.
 *
 * Keys never navigate on their own: arrow keys and typing only change the field, and
 * the page moves on Enter or when the field loses focus. A date chosen in the picker
 * (no key involved) moves at once. Escape puts the shown day back.
 */
export function DateJump({
  selected,
  today,
  first,
  last,
}: {
  selected: string;
  today: string;
  first: string;
  last: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  // The field follows the shown day when the page changes under it.
  const [shown, setShown] = useState(selected);
  const [value, setValue] = useState(selected);
  if (shown !== selected) {
    setShown(selected);
    setValue(selected);
  }
  // True from a key press until the change it causes is committed or dropped.
  const typing = useRef(false);

  useEffect(() => {
    if (refocusAfterJump) {
      refocusAfterJump = false;
      input.current?.focus();
    }
  }, []);

  const go = (raw: string) => {
    typing.current = false;
    const day = jumpDate(raw, first, last);
    if (!day || day === selected) return;
    refocusAfterJump = document.activeElement === input.current;
    signalNavigationStart();
    router.push(dayHref(day, today));
  };

  return (
    <span className="strip-date">
      <CalendarGlyph />
      <input
        ref={input}
        aria-label="Go to a date (Enter to go)"
        type="date"
        min={first}
        max={last}
        value={value}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            go(event.currentTarget.value);
          } else if (event.key === "Escape") {
            typing.current = false;
            setValue(selected);
          } else if (event.key !== "Tab" && event.key !== "Shift") {
            typing.current = true;
          }
        }}
        onPointerDown={() => {
          typing.current = false;
        }}
        onChange={(event) => {
          setValue(event.target.value);
          // A key changed it: wait for Enter or blur. The picker: go now.
          if (!typing.current) go(event.target.value);
        }}
        onBlur={(event) => {
          if (typing.current) go(event.currentTarget.value);
        }}
      />
    </span>
  );
}
