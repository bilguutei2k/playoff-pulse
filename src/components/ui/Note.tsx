/**
 * Note: a footnote under a table or a chart, 13px gray, never wider than 900px. <b> prints in
 * ink; a link inside it is underlined ink.
 *
 *   <Note><b>Small sample.</b> 180 of 500 games scored, none missed.</Note>
 */
export function Note({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <p id={id} className="v-note">
      {children}
    </p>
  );
}

/**
 * Empty: what stands where data would be: a plain sentence, then gray detail, then a way on.
 *
 *   <Empty title="No games on Thursday." action={<TextLink href="/games/2026-12-25">Friday, December 25</TextLink>}>
 *     The next ones are on Friday.
 *   </Empty>
 */
export function Empty({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="v-empty">
      <b>{title}</b> {children ? <span>{children}</span> : null}
      {action ? <div>{action}</div> : null}
    </div>
  );
}

/**
 * Notice: something the reader should know before reading on (scores that could not be loaded,
 * a day whose times moved), between two rules. Not for footnotes. `live` announces it when it
 * appears after the page has loaded.
 */
export function Notice({ children, live = false }: { children: React.ReactNode; live?: boolean }) {
  return (
    <p className="v-notice" role={live ? "status" : undefined}>
      {children}
    </p>
  );
}
