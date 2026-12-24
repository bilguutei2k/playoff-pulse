"use client";

import { PageTitle } from "@/components/ui/PageTitle";
import { Tabs } from "@/components/ui/Tabs";
import { useQueryState } from "@/components/live/useQueryState";
import { parseStandingsFigure, standingsSearch, type StandingsFigure } from "@/lib/view/standings-page";

/**
 * The standings' title with its tabs, around rows the server printed. The rows carry all three
 * figures; `data-show` says which one shows (v-standings.css), so a tab changes no markup and
 * the address works without script.
 */
const TABS: ReadonlyArray<{ key: StandingsFigure; label: string }> = [
  { key: "playoffs", label: "Playoffs" },
  { key: "title", label: "Title" },
  { key: "wins", label: "Wins" },
];

const parse = (search: string) => parseStandingsFigure(new URLSearchParams(search).get("show"));

export function StandingsSwitch({ initial, children }: { initial: StandingsFigure; children: React.ReactNode }) {
  const [figure, setFigure] = useQueryState(initial, parse, standingsSearch);
  return (
    <div data-show={figure}>
      <PageTitle
        title="Standings"
        aside={
          <Tabs
            label="Figure shown"
            current={figure}
            items={TABS.map((tab) => ({ ...tab, href: `/teams${standingsSearch(tab.key)}` }))}
            onSelect={(key) => setFigure(key, "replace")}
          />
        }
      />
      {children}
    </div>
  );
}
