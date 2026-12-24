"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SiteLink } from "@/components/layout/SiteLink";
import { PlayerLink } from "@/components/live/PlayerLink";
import { TeamLink } from "@/components/live/TeamLink";
import { useQueryState } from "@/components/live/useQueryState";
import { Tabs } from "@/components/ui/Tabs";
import {
  parseInjuriesQuery,
  serializeInjuriesQuery,
  type InjuriesQuery,
  type TeamOption,
} from "@/lib/view/filters";
import type { InjuryListPlayer, InjuryListTeam } from "@/lib/view/injury-page";

const STATUSES: ReadonlyArray<{ key: InjuriesQuery["status"]; label: string }> = [
  { key: "all", label: "All" },
  { key: "O", label: "Out" },
  { key: "D", label: "Doubtful" },
  { key: "Q", label: "Questionable" },
  { key: "P", label: "Probable or available" },
  { key: "missed", label: "Missed, not listed" },
];
/** Rows before "Show all", when nothing narrows the list. */
const SHOWN = 20;
/** This section's id, kept in the address so a link to a filtered list opens at the list. */
const ANCHOR = "#every-player";

/**
 * Everyone on every team's list, with a team and a status filter. The server prints it already
 * filtered by the address ("/injuries?team=DET&status=out"), so a link shows its view at once;
 * from there the filters work in place and keep the address, and Back returns to the view before.
 */
export function InjuryList({
  players,
  lists,
  teams,
  initial,
}: {
  players: InjuryListPlayer[];
  lists: InjuryListTeam[];
  /** Every team for the picker, by name. */
  teams: Array<TeamOption & { name: string }>;
  /** The filters in the address, as the server read them. */
  initial: InjuriesQuery;
}) {
  const parse = useCallback((search: string) => parseInjuriesQuery(search, teams), [teams]);
  const serialize = useCallback((state: InjuriesQuery) => serializeInjuriesQuery(state, teams), [teams]);
  const [query, update] = useQueryState(initial, parse, serialize);
  const [all, setAll] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  /** The first row "Show all" added: the keyboard goes on from there, not from a button that is gone. */
  const added = useRef<number | null>(null);
  useEffect(() => {
    if (added.current === null) return;
    table.current?.tBodies[0]?.rows[added.current]?.querySelector("a")?.focus();
    added.current = null;
  }, [all]);

  const choose = (next: InjuriesQuery) => {
    if (window.location.hash !== ANCHOR) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${ANCHOR}`);
    update(next);
  };

  const filtered = query.team !== "all" || query.status !== "all";
  const found = players.filter(
    (row) => (query.team === "all" || row.teamId === query.team) && (query.status === "all" || row.filter === query.status),
  );
  const rows = all || found.length <= SHOWN + 5 ? found : found.slice(0, SHOWN);
  const list = query.team === "all" ? null : lists.find((team) => team.teamId === query.team);

  const showAll = () => {
    added.current = rows.length;
    setAll(true);
  };

  return (
    <>
      <div className="inj-filters">
        <div className="inj-pick">
          <label htmlFor="injury-team" className="sr-only">Team</label>
          <select id="injury-team" value={query.team} onChange={(event) => choose({ ...query, team: event.target.value })}>
            <option value="all">All teams</option>
            {teams.map((team) => (
              <option key={team.id} value={team.id}>{team.name}</option>
            ))}
          </select>
        </div>
        <Tabs
          label="Status"
          current={query.status}
          items={STATUSES.map(({ key, label }) => ({ key, label, href: `/injuries${serialize({ ...query, status: key })}${ANCHOR}` }))}
          onSelect={(status) => choose({ ...query, status })}
        />
      </div>

      <p role="status" className="inj-count">
        {`${found.length} ${found.length === 1 ? "player" : "players"}${filtered ? (found.length === 1 ? " matches" : " match") : ""}. `}
        {filtered ? (
          <button type="button" onClick={() => choose({ team: "all", status: "all" })}>Clear filters</button>
        ) : null}
      </p>
      {list ? (
        <p className="inj-count">
          {list.next && list.gameId ? (
            <>
              Next game <SiteLink href={`/game/${list.gameId}`}>{list.next}</SiteLink>, {list.total} points missing.{" "}
            </>
          ) : null}
          {list.source}
        </p>
      ) : null}

      {rows.length > 0 ? (
        <table ref={table} className="v-table inj-table">
          <caption className="sr-only">Every player listed, most points first</caption>
          <thead>
            <tr>
              <th scope="col" className="v-left">Player</th>
              <th scope="col" className="v-left inj-wide">Team</th>
              <th scope="col" className="v-left inj-wide">Status</th>
              <th scope="col" className="v-left inj-wide">Reason</th>
              <th scope="col" className="v-left inj-wide">Season odds count him out</th>
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">
                  <PlayerLink athleteId={row.athleteId} name={row.name} className="inj-player" />
                  <span className="inj-under">
                    <TeamLink teamId={row.teamId} form="code" link={false} />
                    {` · ${row.label} · ${row.reason}`}
                    {row.back ? <span className="inj-back">{row.back}</span> : null}
                  </span>
                </th>
                <td className="v-left inj-wide"><TeamLink teamId={row.teamId} logo={22} /></td>
                <td className={row.certain ? "v-left inj-wide" : "v-left inj-wide v-gray"}>{row.label}</td>
                <td className="v-left inj-wide inj-why">
                  {row.reason}
                  {row.back ? <span className="inj-back">{row.back}</span> : null}
                </td>
                <td className="v-left inj-wide">{row.out ?? <span className="v-gray">–</span>}</td>
                <td><b>{row.pointsText}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="inj-none">No player matches these filters.</p>
      )}
      {rows.length < found.length ? (
        <p className="inj-all">
          <button type="button" className="v-link" onClick={showAll}>{`Show all ${found.length}`}</button>
        </p>
      ) : null}
    </>
  );
}
