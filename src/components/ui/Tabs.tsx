import { SiteLink } from "@/components/layout/SiteLink";

/**
 * Tabs: words that change the view, the chosen one in ink over a 4px bar. They are links, so a
 * view has an address and works without script:
 *
 *   <Tabs label="Conference" current="east" items={[
 *     { key: "league", label: "League", href: "/teams" },
 *     { key: "east", label: "East", href: "/teams?conference=east" },
 *   ]} />
 *
 * In a client component that already holds the data, `onSelect` switches in place: it gets the
 * key and the link does not navigate (a modified click still opens the address). Write the URL
 * with useQueryState there, so the address, Back and a shared link agree:
 *
 *   <Tabs … onSelect={(key) => setView({ ...view, conference: key })} />
 *
 * Choosing a tab moves nothing: each word holds its bold width. For more than about six, or
 * long words, on a phone they wrap; keep them short instead.
 */
export type TabItem<Key extends string = string> = { key: Key; label: string; href: string };

export function Tabs<Key extends string>({
  label,
  items,
  current,
  onSelect,
}: {
  /** What the choice is, for a screen reader: "Conference". */
  label: string;
  items: ReadonlyArray<TabItem<Key>>;
  current: Key;
  onSelect?: (key: Key) => void;
}) {
  return (
    <nav aria-label={label} className="v-tabs">
      {items.map((item) => (
        <SiteLink
          key={item.key}
          href={item.href}
          replace
          scroll={false}
          className="v-tab"
          data-label={item.label}
          aria-current={item.key === current ? "true" : undefined}
          onClick={
            onSelect
              ? (event) => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  onSelect(item.key);
                }
              : undefined
          }
        >
          {item.label}
        </SiteLink>
      ))}
    </nav>
  );
}
