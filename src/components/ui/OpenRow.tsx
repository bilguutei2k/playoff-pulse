/**
 * OpenRow: a row that opens in place. A plus at its right turns into a minus, the row and what
 * it opened share the row shade, and nothing above moves. A native <details>, so it works
 * before the page is live and from the keyboard, and the browser's find opens it.
 *
 *   <OpenRow summary={<TeamLink teamId="29" strong logo={28} link={false} />}>
 *     … anything, links included …
 *   </OpenRow>
 *
 * Keep links out of `summary` (link={false}): the whole row is the button. Rows that share a
 * `group` close each other. It runs 16px past its column on both sides, like every row that
 * shades. For a table row use OpenTableRow.
 */
export function OpenRow({
  summary,
  children,
  open,
  group,
}: {
  summary: React.ReactNode;
  children: React.ReactNode;
  /** Open on arrival. */
  open?: boolean;
  group?: string;
}) {
  return (
    <details className="v-open" open={open} name={group}>
      <summary>
        {summary}
        <Plus />
      </summary>
      <div className="v-open-panel">{children}</div>
    </details>
  );
}

/** The plus alone: it turns into a minus inside [open] > summary, [data-open] or [aria-expanded="true"]. */
export function Plus() {
  return <i aria-hidden className="v-plus" />;
}
