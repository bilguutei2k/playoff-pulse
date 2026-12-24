/**
 * PageTitle: the head of a page. The name at 80px (40 on a phone) and, at its right from
 * 1024px, either a gray standfirst standing over the right-hand column or a control such as
 * tabs; below 1024px that follows underneath. It carries its own top margin, so it comes
 * first in a .pp-container, straight under the strips.
 *
 *   <PageTitle title="Rankings" note="Every team at full strength." />
 *   <PageTitle title="Players" aside={<Tabs … />} />
 *   <PageTitle size="day" title="Monday, December 21" note={<><b>Favorites won 5 of 8.</b> …</>} />
 *
 * One h1 a page. A page whose drawing shows no title (the game page) uses
 * <h1 className="sr-only"> instead.
 */
export function PageTitle({
  title,
  note,
  aside,
  size = "page",
  id,
}: {
  title: React.ReactNode;
  /** The standfirst: one or two gray sentences; <b> prints in ink. */
  note?: React.ReactNode;
  /** A control in the standfirst's place, at the right edge. */
  aside?: React.ReactNode;
  /** "day": a date at 40px (31 on a phone), on one line with its sentence. */
  size?: "page" | "day";
  id?: string;
}) {
  return (
    <div className={size === "day" ? "v-title v-title-day" : "v-title"}>
      <h1 id={id}>{title}</h1>
      {note ? <p className="v-title-note">{note}</p> : null}
      {aside ? <div className="v-title-aside">{aside}</div> : null}
    </div>
  );
}
