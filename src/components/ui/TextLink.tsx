import { SiteLink } from "@/components/layout/SiteLink";

/**
 * TextLink: a link that looks like one: bold, underlined at rest, heavier when pointed at. For
 * a link that stands alone ("Full record", "All odds"). Inside a sentence, a plain SiteLink in
 * a .v-note or .v-prose is underlined by its place.
 *
 *   <TextLink href="/record">Full record</TextLink>
 *
 * Its touch area reaches 11px past the words; keep 8px or more between two of them. A button
 * that reads as a link takes the same class: <button type="button" className="v-link">.
 */
export function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  if (/^https?:/.test(href)) {
    return (
      <a href={href} className="v-link">
        {children}
      </a>
    );
  }
  return (
    <SiteLink href={href} className="v-link">
      {children}
    </SiteLink>
  );
}
