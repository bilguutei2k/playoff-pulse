import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLink } from "@/components/live/TeamLink";
import { titleOddsChange } from "@/lib/season/history";
import type { LiveState } from "@/lib/season/types";
import { formatChance, formatPointChange } from "@/lib/utils/format";
import { formatShortDay } from "@/lib/utils/dates";
import { teamColor } from "@/lib/view/teams";

function titleLeaders(state: LiveState, count: number) {
  return [...state.forecast.teams].sort((a, b) => b.champion - a.champion).slice(0, count);
}

/** Each leader in the strip shows from the width that holds it on one line: one team, then two from 384 px, three from 640 px. */
const STRIP_FROM = ["inline-flex", "hidden min-[24rem]:inline-flex", "hidden sm:inline-flex"];

/** The title race in one line, for the front page below 1024 px: the likeliest champions and a link to all odds. */
export function TitleStrip({ state }: { state: LiveState }) {
  const top = titleLeaders(state, 3);
  if (top.length === 0) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 border-y border-line text-14 min-[26.25rem]:gap-x-4">
      <span className="font-bold">Title race</span>
      {top.map((team, index) => (
        <span key={team.teamId} className={`${STRIP_FROM[index]} min-h-11 items-center gap-1.5`}>
          <TeamLink teamId={team.teamId} form="code" logo={16} />
          <span className="num">{formatChance(team.champion)}</span>
        </span>
      ))}
      <SiteLink href="/odds" className="ml-auto inline-flex min-h-11 items-center font-bold hover:underline hover:underline-offset-4">
        All odds
        <span aria-hidden className="ml-[0.3em]">
          →
        </span>
      </SiteLink>
    </p>
  );
}

/**
 * The likeliest champions as bars in team colors, with the move since the last day the
 * odds changed, in percentage points. Bars are scaled to the leader.
 */
export function TitleRace({ state, count = 8, headingLevel = 2 }: { state: LiveState; count?: number; headingLevel?: 2 | 3 }) {
  const change = titleOddsChange(state.history);
  const top = titleLeaders(state, count);
  const max = Math.max(0.0001, top[0]?.champion ?? 0);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby="title-race">
      <div className="sh">
        <Heading id="title-race">Title race</Heading>
        <SiteLink href="/odds">All odds</SiteLink>
      </div>
      <table className="w-full text-[14px]">
        <caption className="sr-only">
          Chance to win the championship, top {count} teams{change ? `, with the change since ${formatShortDay(change.since)} in percentage points` : ""}
        </caption>
        <thead>
          <tr className="text-[13px] text-ink-2">
            <th scope="col" className="pb-2 text-left font-normal">
              <span className="sr-only">Team</span>
            </th>
            <th scope="col" className="w-full pb-2">
              <span className="sr-only">Bar</span>
            </th>
            <th scope="col" className="pb-2 pl-2.5 text-right font-normal">Title</th>
            <th scope="col" className="pb-2 pl-2.5 text-right font-normal" title={change ? `Since ${formatShortDay(change.since)}, percentage points` : undefined}>
              Change
            </th>
          </tr>
        </thead>
        <tbody>
          {top.map((team) => {
            const delta = change?.change[team.teamId];
            return (
              <tr key={team.teamId}>
                <th scope="row" className="pr-2.5 text-left font-normal">
                  <TeamLink teamId={team.teamId} logo={18} className="min-h-11 whitespace-nowrap py-1 lg:min-h-8" />
                </th>
                <td aria-hidden>
                  <span
                    className="block h-2.5"
                    style={{ width: `${Math.max(1, (team.champion / max) * 100)}%`, background: teamColor(team.teamId) }}
                  />
                </td>
                <td className="num pl-2.5 text-right font-bold">{formatChance(team.champion)}</td>
                <td className="num whitespace-nowrap pl-2.5 text-right text-[13px] text-ink-2">
                  {delta === undefined ? "–" : formatPointChange(delta)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2.5 text-[13px] text-ink-2">
        {state.forecast.iterations.toLocaleString("en-US")} simulations. No skill claimed for title odds.
        {change ? ` Change since ${formatShortDay(change.since)}, in points.` : ""}
      </p>
    </section>
  );
}
