import type { TileKind } from "@/components/ui/Tile";

/**
 * Key: what the marks on this page mean, in the order given. Show only the kinds the page uses.
 *
 *   <Key items={[{ mark: "sealed", label: "Sealed before tip" }, { mark: "live", label: "Live estimate, never scored" }]} />
 *
 * Marks: "sealed", "live" and "projected" are the tile's three looks; "won", "lost" and "next"
 * the week strip's squares; { color } a bar's or a line's color. An item without a mark is
 * plain text ("Times PST").
 */
export type KeyMark = TileKind | "won" | "lost" | "next" | { color: string };

const CLASS: Record<Extract<KeyMark, string>, string> = {
  sealed: "v-swatch",
  live: "v-swatch v-swatch-live",
  projected: "v-swatch v-swatch-projected",
  won: "v-swatch v-swatch-mark",
  lost: "v-swatch v-swatch-mark-lost",
  next: "v-swatch v-swatch-mark-next",
};

export function Key({ items }: { items: ReadonlyArray<{ mark?: KeyMark; label: React.ReactNode }> }) {
  return (
    <ul className="v-key" aria-label="Key">
      {items.map(({ mark, label }, index) => (
        <li key={index}>
          {mark === undefined ? null : typeof mark === "string" ? (
            <i aria-hidden className={CLASS[mark]} />
          ) : (
            <i aria-hidden className="v-swatch" style={{ background: mark.color }} />
          )}
          {label}
        </li>
      ))}
    </ul>
  );
}
