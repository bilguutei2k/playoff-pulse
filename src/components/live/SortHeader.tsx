/**
 * SortHeader: one sortable column heading. Renders the <th> with aria-sort and a button that
 * sorts; the chosen column is ink and bold, with a triangle on the rule under the head that
 * points down for largest first. Use it inside a client component that owns the sort state; it
 * holds none itself.
 *
 *   <SortHeader
 *     label="Proj."
 *     active={sort.key === "proj"}
 *     descending={sort.descending}
 *     onSort={() => sortBy("proj")}
 *     align="right"                         // numbers; the default "left" is for names
 *     title="Projected regular-season wins" // optional: mouse tooltip on the button
 *     hint="Projected wins at the end of the regular season."  // optional "?" Hint
 *   />
 *
 * Made for a .v-table (v-parts.css), where the triangle lands on the rule. aria-sort is
 * "ascending", "descending" or "none" on every sortable column. SortButton is the button
 * alone, for rows that are not a table: say the order in words beside it.
 */
import { Hint } from "@/components/live/Hint";

export function SortButton({
  label,
  active,
  descending,
  onSort,
  title,
}: {
  label: React.ReactNode;
  active: boolean;
  descending: boolean;
  onSort: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onSort}
      title={title}
      className="v-sort"
      data-active={active ? (descending ? "down" : "up") : undefined}
    >
      {label}
    </button>
  );
}

export function SortHeader({
  label,
  active,
  descending,
  onSort,
  align = "left",
  title,
  hint,
  hintLabel,
  className = "",
}: {
  label: React.ReactNode;
  active: boolean;
  descending: boolean;
  onSort: () => void;
  align?: "left" | "right";
  title?: string;
  /** An explanation behind a "?" button after the label (Hint). */
  hint?: React.ReactNode;
  /** The term the hint explains; defaults to the label when it is a string. */
  hintLabel?: string;
  className?: string;
}) {
  const sort = active ? (descending ? "descending" : "ascending") : "none";
  return (
    <th scope="col" aria-sort={sort} className={`${align === "right" ? "nm" : "v-left"} ${className}`}>
      <span className={`sort-head ${align === "right" ? "justify-end" : ""}`}>
        <SortButton label={label} active={active} descending={descending} onSort={onSort} title={title} />
        {hint ? (
          <Hint label={hintLabel ?? (typeof label === "string" ? label : "This column")}>{hint}</Hint>
        ) : null}
      </span>
    </th>
  );
}
