/** The line drawings the shell uses. Decorative: words beside them say what they do. */

export function SearchGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2">
      <circle cx="7.5" cy="7.5" r="5.5" />
      <path d="M11.7 11.7L16.6 16.6" />
    </svg>
  );
}

export function CloseGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" stroke="currentColor" strokeWidth="2.2">
      <path d="M2 2L14 14M14 2L2 14" />
    </svg>
  );
}

export function ChevronGlyph({ to }: { to: "left" | "right" }) {
  return (
    <svg width="16" height="17" viewBox="0 0 16 17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2">
      <path d={to === "left" ? "M10.5 3L5 8.5L10.5 14" : "M5.5 3L11 8.5L5.5 14"} />
    </svg>
  );
}

export function CalendarGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M2 4H16V16H2ZM2 8H16M6 1V5M12 1V5" />
    </svg>
  );
}
