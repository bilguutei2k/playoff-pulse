/**
 * Tile: 548's number for one side. Solid is sealed before tip and scored; outlined is a live
 * estimate and dashed a projection or a number not sealed yet, neither ever scored.
 *
 *   <Tile kind="sealed" code="CHA" percent={54} />          "CHA 54%"
 *   <Tile kind="live" code="LAL" percent={77} width={92} /> one width for a column of tiles
 *   <Tile kind="projected" size="xl" percent={79} />        the big one, its % sign raised
 *
 * Sizes: "small" 24px tall, "normal" 30 (28 on a phone), "xl" 256 by 164 (98 by 66 below
 * 1024px). An xl tile takes its size from --v-tile-w, its width: set it on a parent to draw
 * another size (the odds page's 216). `percent` is what the page prints elsewhere, already
 * rounded: a whole number, or a string such as "<1" or ">99". `label` reads out in place of the
 * bare number wherever the words around the tile do not say what it is.
 */
export type TileKind = "sealed" | "live" | "projected";

export function Tile({
  kind,
  percent,
  code,
  size = "normal",
  width,
  label,
}: {
  kind: TileKind;
  percent: number | string;
  code?: string;
  size?: "small" | "normal" | "xl";
  /** A fixed width in px, so tiles in a column line up. */
  width?: number;
  label?: string;
}) {
  const text = `${code ? `${code} ` : ""}${percent}`;
  return (
    <span
      className={`v-tile${size === "normal" ? "" : ` v-tile-${size}`}`}
      data-kind={kind}
      data-long={size === "xl" && String(percent).length > 2 ? "" : undefined}
      style={width ? { width, paddingInline: 0 } : undefined}
    >
      {label ? <span className="sr-only">{label}</span> : null}
      {size === "xl" ? (
        <span aria-hidden={label ? true : undefined} style={{ display: "contents" }}>
          {percent}
          <small>%</small>
        </span>
      ) : (
        <span aria-hidden={label ? true : undefined}>{`${text}%`}</span>
      )}
    </span>
  );
}
