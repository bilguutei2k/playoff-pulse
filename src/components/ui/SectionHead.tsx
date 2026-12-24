/**
 * SectionHead: a rule, a heading, and at most one short note. The note is gray at the right
 * edge; when something else belongs there (a link, tabs, a key), pass that as `right` and the
 * note stays beside the heading. On a phone whatever does not fit goes to its own line, left.
 *
 *   <SectionHead id="title-race" title="Title race" right={<TextLink href="/odds">All odds</TextLink>} />
 *   <SectionHead title="Moved since Sunday" note="Chance to make the playoffs" />
 *   <SectionHead title="Ten games" note="The more of a team's color, the better its chance" right={<Key … />} />
 *   <SectionHead title="Full strength" plain right={<Tabs … />} />
 *
 * With an `id`, give the section aria-labelledby={id}.
 */
export function SectionHead({
  title,
  id,
  note,
  right,
  plain = false,
  as: Heading = "h2",
}: {
  title: React.ReactNode;
  id?: string;
  note?: React.ReactNode;
  right?: React.ReactNode;
  /** No rule and less room: a heading inside a section, or one with tabs beside it. */
  plain?: boolean;
  as?: "h2" | "h3";
}) {
  const classes = ["v-sh", plain ? "v-sh-plain" : "", right && plain ? "v-sh-center" : ""].filter(Boolean).join(" ");
  return (
    <div className={classes}>
      <Heading id={id}>{title}</Heading>
      {note ? <span className={right ? "v-sh-note v-sh-beside" : "v-sh-note"}>{note}</span> : null}
      {right}
    </div>
  );
}
