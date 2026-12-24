"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryState } from "@/components/live/useQueryState";
import { FindField } from "@/components/ui/FindField";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { TeamStrip } from "@/components/ui/TeamStrip";
import { PlayerLine } from "@/app/players/PlayerLine";
import { PlayersList } from "@/app/players/PlayersList";
import { MINUTES, parsePlayersQuery, serializePlayersQuery, teamPlayersHref, type PlayersQuery } from "@/app/players/query";
import { ScoringMap } from "@/app/players/ScoringMap";
import type { SeasonSeed } from "@/app/players/useSeason";
import { onMap } from "@/lib/view/player-map";
import {
  countText,
  defaultDescending,
  mapLeader,
  minutesText,
  nobodyText,
  rowMatcher,
  sortRows,
  unpackRow,
  type PackedRow,
  type PlayerRow,
  type SortKey,
} from "@/lib/view/player-rows";
import { teamDisplay } from "@/lib/view/teams";

/** Rows shown at first, and with each press of the button. */
const PAGE = 25;

/** The orders a list offers: a heading sorts by its column, this one also by what a narrow table has no heading for. */
const ORDERS: ReadonlyArray<{ value: string; label: string; key: SortKey; descending: boolean }> = [
  ...(
    [
      ["points", "points"],
      ["rebounds", "rebounds"],
      ["assists", "assists"],
      ["steals", "steals"],
      ["blocks", "blocks"],
      ["turnovers", "turnovers"],
      ["minutes", "minutes"],
      ["games", "games"],
      ["starts", "starts"],
      ["trueShooting", "true shooting"],
      ["fieldGoal", "field goal percent"],
      ["threePoint", "three-point percent"],
      ["freeThrow", "free throw percent"],
      ["name", "name"],
    ] as const
  ).map(([key, label]) => ({ value: key, label, key, descending: defaultDescending(key) })),
  { value: "team", label: "team, A to Z", key: "team", descending: false },
  { value: "team-back", label: "team, Z to A", key: "team", descending: true },
  { value: "status", label: "status, out first", key: "status", descending: false },
  { value: "status-back", label: "status, out last", key: "status", descending: true },
];

/** Words that are a list to pick from: the browser's own, over the words. */
function ListPick({ label, value, options, onPick }: { label: string; value: string; options: ReadonlyArray<{ value: string; label: string }>; onPick: (value: string) => void }) {
  return (
    <label className="v-pick ply-pick">
      <span aria-hidden>{options.find((option) => option.value === value)?.label}</span>
      <svg width="22" height="14" viewBox="0 0 22 14" aria-hidden="true">
        <path d="M2 2L11 11L20 2" fill="none" stroke="currentColor" strokeWidth="4" />
      </svg>
      <select aria-label={label} value={value} onChange={(event) => onPick(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * /players: the teams, the search, the player shown, the map and the table, all of one state
 * that the address carries. The server prints the page for the address it was asked for; every
 * change after that happens here, on the rows it sent.
 */
export function PlayersBoard({
  packed,
  search,
  seed,
  boxScores,
  scoreLabel,
  children,
}: {
  packed: readonly PackedRow[];
  /** The query string the server printed the page for. */
  search: string;
  seed: SeasonSeed;
  boxScores: number;
  scoreLabel: string;
  /** The footnotes, finished on the server. */
  children: React.ReactNode;
}) {
  const rows = useMemo(() => packed.map(unpackRow), [packed]);
  const initial = useMemo(() => parsePlayersQuery(search), [search]);
  // A new address from the server (a link to another player) re-reads the state; an equal one keeps it.
  const parse = useCallback((text: string) => (text.replace(/^\?/, "") === search ? initial : parsePlayersQuery(text)), [search, initial]);
  const [query, update] = useQueryState(initial, parse, serializePlayersQuery);

  const [count, setCount] = useState(PAGE);
  const [open, setOpen] = useState(initial.player);
  const [printed, setPrinted] = useState(search);
  if (search !== printed) {
    // A link to another player while the page is up opens his row, as arriving at it does.
    setPrinted(search);
    if (initial.player !== query.player) setOpen(initial.player);
  }
  const table = useRef<HTMLDivElement>(null);
  /** The first row the last press of "Show 25 more" added: the keyboard goes on from there. */
  const added = useRef<number | null>(null);

  const { q, min, team, sort, descending } = query;
  const listed = useMemo(
    () => sortRows(rows.filter(rowMatcher({ q, min, team })), sort, descending, (teamId) => teamDisplay(teamId).code),
    [rows, q, min, team, sort, descending],
  );
  const narrowed = q.trim() !== "" || team !== null;
  const everyone = useMemo(() => rows.filter(rowMatcher({ q: "", min, team: null })).length, [rows, min]);

  useEffect(() => {
    if (added.current === null) return;
    table.current?.querySelectorAll<HTMLButtonElement>(".v-open-btn")[added.current]?.focus();
    added.current = null;
  }, [count]);

  /** A change of what is listed: the list starts over, closed, and nobody is chosen. */
  const change = (next: Partial<PlayersQuery>, history: "push" | "replace" = "push") => {
    setCount(PAGE);
    setOpen(null);
    update({ ...query, player: null, ...next }, history);
  };
  const clear = () => change({ q: "", team: null });
  const choose = useCallback((id: string | null) => update({ ...query, player: id }, "replace"), [query, update]);
  const orderBy = (key: SortKey, down: boolean) => {
    setCount(PAGE);
    setOpen(null);
    update({ ...query, sort: key, descending: down });
  };

  const teamName = team ? teamDisplay(team).shortName : null;
  const order = ORDERS.find((option) => option.key === sort && option.descending === descending) ?? ORDERS.find((option) => option.key === sort);
  const without = listed.length === 0 && min > 0 ? rows.filter(rowMatcher({ q, min: 0, team })).length : 0;

  return (
    <>
      <TeamStrip label="Players by team" current={team} hrefFor={teamPlayersHref} onSelect={(id) => change({ team: id === team ? null : id })} />
      <main>
        <div className="pp-container ply-top">
          <PageTitle title="Players" aside={<FindField label="Find a player" value={q} onChange={(text) => change({ q: text }, "replace")} />} />
        </div>
        <Explorer rows={rows} listed={listed} query={query} seed={seed} onChoose={choose} />
        <div className="pp-container">
          <section aria-labelledby="players-count" className="v-sec">
            <SectionHead
              id="players-count"
              title={countText(listed.length, teamName)}
              note={
                <span className="ply-picks">
                  {narrowed ? (
                    <button type="button" className="v-link" onClick={clear}>
                      Show all {everyone.toLocaleString("en-US")}
                    </button>
                  ) : null}
                  <ListPick
                    label="Least minutes a game"
                    value={String(min)}
                    options={MINUTES.map((value) => ({ value: String(value), label: minutesText(value) }))}
                    onPick={(value) => change({ min: Number(value) })}
                  />
                  <ListPick
                    label="Sort by"
                    value={order?.value ?? "points"}
                    options={ORDERS.map(({ value, label }) => ({ value, label: `By ${label}` }))}
                    onPick={(value) => {
                      const picked = ORDERS.find((option) => option.value === value);
                      if (picked) orderBy(picked.key, picked.descending);
                    }}
                  />
                </span>
              }
              right={<span className="v-sh-note ply-source">Per game, from {boxScores.toLocaleString("en-US")} box scores</span>}
            />
            <p role="status" className="sr-only">
              {countText(listed.length, teamName)}, {Math.min(count, listed.length)} shown
            </p>
            {listed.length > 0 ? (
              <div ref={table}>
                <PlayersList
                  rows={listed.slice(0, count)}
                  sort={sort}
                  descending={descending}
                  onSort={(key) => orderBy(key, key === sort ? !descending : defaultDescending(key))}
                  open={open}
                  onOpen={(id) => {
                    setOpen(id);
                    choose(id);
                  }}
                  seed={seed}
                  scoreLabel={scoreLabel}
                />
              </div>
            ) : (
              <p className="ply-nobody">
                {nobodyText({ q, min, teamName, without })}{" "}
                {without > 0 ? (
                  <button type="button" className="v-link" onClick={() => change({ min: 0 })}>
                    {without === 1 ? "Show him" : `Show ${without}`}
                  </button>
                ) : (
                  <button type="button" className="v-link" onClick={() => change({ q: "", team: null, min: everyone > 0 ? min : 0 })}>
                    Show all {(everyone > 0 ? everyone : rows.length).toLocaleString("en-US")}
                  </button>
                )}
              </p>
            )}
            {listed.length > count ? (
              <p className="ply-morerows">
                <button
                  type="button"
                  className="v-link"
                  onClick={() => {
                    added.current = count;
                    setCount(count + PAGE);
                  }}
                >
                  Show {Math.min(PAGE, listed.length - count)} more
                </button>
                <span className="v-gray">
                  {count} of {listed.length.toLocaleString("en-US")}
                </span>
              </p>
            ) : null}
            {children}
          </section>
        </div>
      </main>
    </>
  );
}

/** The player shown and the map. What the pointer is over is kept here, so the table never prints again for it. */
function Explorer({
  rows,
  listed,
  query,
  seed,
  onChoose,
}: {
  rows: readonly PlayerRow[];
  /** The table's players, in its order. */
  listed: readonly PlayerRow[];
  query: PlayersQuery;
  seed: SeasonSeed;
  onChoose: (id: string | null) => void;
}) {
  const [pointed, setPointed] = useState<string | null>(null);
  const walking = useRef(0);
  const { q, min, team, player } = query;

  const mapped = useMemo(() => rows.filter(onMap).sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name)), [rows]);
  const filtered = q.trim() !== "" || team !== null || min > 10;
  const found = useMemo(() => (filtered ? new Set(listed.map((row) => row.id)) : null), [filtered, listed]);
  const leader = useMemo(() => mapLeader(rows) ?? listed[0] ?? rows[0], [rows, listed]);
  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);

  useEffect(() => () => window.clearTimeout(walking.current), []);

  const aimed = byId.get(pointed ?? "") ?? byId.get(player ?? "") ?? null;
  const row = aimed ?? (filtered ? listed[0] : null) ?? leader;
  // A filter that finds nobody leaves the leader's line, but no ring: he is not what was asked for.
  const shown = onMap(row) && (aimed !== null || !filtered || listed.length > 0) ? row : null;

  return (
    <>
      <div className="pp-container">
        <PlayerLine row={row} seed={seed} pointed={pointed !== null} />
      </div>
      {mapped.length > 0 ? (
        <ScoringMap
          rows={mapped}
          found={found}
          oneTeam={team !== null}
          shown={shown}
          aimed={aimed !== null}
          onPoint={(id) => {
            window.clearTimeout(walking.current);
            setPointed(id);
          }}
          onPick={(id) => {
            window.clearTimeout(walking.current);
            setPointed(null);
            onChoose(id);
          }}
          // The address follows once the keys rest: a browser takes only so many changes of it a minute.
          onWalk={(id) => {
            setPointed(id);
            window.clearTimeout(walking.current);
            walking.current = window.setTimeout(() => {
              setPointed(null);
              onChoose(id);
            }, 400);
          }}
        />
      ) : null}
      <div className="pp-container">
        {mapped.length > 0 ? (
          <div className="ply-axes">
            <p>
              <b>Up</b> scores more per shot<span className="v-wide">, in true shooting</span>
            </p>
            <p>
              <b>Right</b> shoots more<span className="v-wide">, in true shots per 36 minutes</span>
            </p>
            <p className="v-narrow">A line joins equal points per 36 minutes</p>
          </div>
        ) : (
          <p className="v-note">The map of scoring starts once somebody has taken 100 true shots.</p>
        )}
      </div>
    </>
  );
}
