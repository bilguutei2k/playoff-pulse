"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SearchIndexResponse } from "@/app/api/search-index/route";
import { FreshnessLine } from "@/components/layout/FreshnessChip";
import { CloseGlyph, SearchGlyph } from "@/components/layout/Glyphs";
import { NAV_ITEMS, NavLinks } from "@/components/layout/NavLinks";
import { signalNavigationStart } from "@/components/layout/NavProgress";
import { SiteLink } from "@/components/layout/SiteLink";
import {
  find,
  idleRows,
  preparePlayers,
  prepareTeams,
  searchTeamList,
  type FoundRow,
  type PreparedPlayer,
  type SearchGame,
  type SearchPage,
} from "@/components/layout/site-search-match";
import { TeamLogo } from "@/components/live/TeamLogo";
import type { Delivery } from "@/lib/live-data/published";
import { slateDateAt } from "@/lib/season/dates";
import type { SlateView } from "@/lib/season/slate";
import { formatTimePt, formatWeekday } from "@/lib/utils/dates";
import { livePeriodAndClock } from "@/lib/view/live-clock";
import { gameHref, playerHref } from "@/lib/view/routes";
import { teamDisplay } from "@/lib/view/teams";

/**
 * The masthead's finder. Mounted once in Header.tsx. One button serves every width: "Search"
 * from 1024px, where a white panel opens over the masthead and the page behind it fades, and
 * "Menu" below, where the same panel is a full-screen sheet with the pages listed under the
 * field. "/" opens it from anywhere except while typing in a field.
 *
 * A modal <dialog> holds an ARIA 1.2 combobox: focus stays in the field, the arrow keys move
 * the active result (aria-activedescendant; the first is active as you type), Enter opens it
 * (Cmd/Ctrl+Enter in a new tab), Escape or Close closes the panel and focus returns to the
 * button. Every result is a real link, so a click, middle click or modified click behaves like
 * any link. Under a finger the field does not take focus on opening: the keyboard would cover
 * the menu.
 *
 * The 30 teams and the pages are bundled; players, records and the coming games come from
 * /api/search-index the first time the finder opens, today's scores from /api/live/today each
 * time. Matching and order: site-search-match.ts. Styles: search.css (.ss-*).
 */

const TEAMS = prepareTeams(searchTeamList());
const PAGE_KEYS: Record<string, string[]> = {
  "/games": ["scores", "schedule", "today"],
  "/teams": ["teams"],
  "/record": ["accuracy"],
  "/how-it-works": ["method"],
};
const PAGES: SearchPage[] = [
  ...NAV_ITEMS.map(({ href, label }) => ({ name: label, href, keys: PAGE_KEYS[href] })),
  { name: "Top 20", href: "/top-20" },
  { name: "About", href: "/about" },
  { name: "Full method", href: "/how-it-works/method" },
];

// Fixed ids, not useId: the finder is mounted once, and a generated id is one more thing that can
// differ between the server's markup and the browser's.
const LIST_ID = "ss-list";
const TITLE_ID = "ss-title";
const HELP_ID = "ss-help";
const optionId = (index: number) => `ss-option-${index}`;

/** A tab left open asks for the index again after this long. */
const INDEX_TTL_MS = 10 * 60_000;

type Index = { players: PreparedPlayer[]; records: Record<string, string>; games: SearchIndexResponse["games"] };
type Load = { state: "idle" | "loading" | "error"; index: Index | null } | { state: "ready"; index: Index };

let cached: { at: number; index: Promise<Index> } | null = null;

function loadIndex(): Promise<Index> {
  if (cached && Date.now() - cached.at < INDEX_TTL_MS) return cached.index;
  const index = fetch("/api/search-index")
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<Partial<SearchIndexResponse>>;
    })
    .then((body) => ({
      players: preparePlayers(Array.isArray(body.players) ? body.players : []),
      records: body.records ?? {},
      games: Array.isArray(body.games) ? body.games : [],
    }))
    .catch((error: unknown) => {
      cached = null;
      throw error;
    });
  cached = { at: Date.now(), index };
  return index;
}

/** The coming games from the index, with today's slate as ESPN has it now laid over them. */
function mergeGames(ahead: SearchIndexResponse["games"], today: SlateView["games"]): SearchGame[] {
  const games = new Map<string, SearchGame>(
    ahead.map((game) => [game.id, { ...game, state: "next", awayScore: null, homeScore: null, detail: "" }]),
  );
  for (const { id, awayId, homeId, tipUtc, etDate, status, awayScore, homeScore, statusDetail } of today) {
    const state = status === "in-progress" ? "live" : status === "scheduled" ? "next" : status === "final" ? "final" : null;
    if (state === null) games.delete(id);
    else games.set(id, { id, awayId, homeId, tipUtc, etDate, state, awayScore, homeScore, detail: statusDetail });
  }
  return [...games.values()];
}

/** "102–109, 3rd 4:12", "7:30 PM PST", "Fri 7:30 PM PST". */
function gameValue(game: SearchGame, today: string): string {
  if (game.state === "next") return `${game.etDate === today ? "" : `${formatWeekday(game.etDate)} `}${formatTimePt(game.tipUtc)}`;
  const score = `${game.awayScore ?? 0}–${game.homeScore ?? 0}`;
  const where = game.state === "final" ? "final" : livePeriodAndClock(game.detail);
  return where ? `${score}, ${where}` : score;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function SiteSearch({ stamp, delivery }: { stamp: string; delivery: Delivery }) {
  const router = useRouter();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const savedOverflow = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [load, setLoad] = useState<Load>({ state: "idle", index: null });
  const [slate, setSlate] = useState<SlateView["games"]>([]);

  const fetchIndex = useCallback(() => {
    setLoad((current) => (current.index ? current : { state: "loading", index: null }));
    loadIndex().then(
      (index) => setLoad({ state: "ready", index }),
      () => setLoad((current) => (current.index ? current : { state: "error", index: null })),
    );
  }, []);

  const openFinder = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    savedOverflow.current = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    setQuery("");
    setActive(0);
    setOpen(true);
    fetchIndex();
    // Scores are a bonus here: without them the coming games still show, by tip time.
    fetch("/api/live/today")
      .then((response) => (response.ok ? (response.json() as Promise<SlateView>) : null))
      .then((view) => view && setSlate(view.games))
      .catch(() => undefined);
    const touch = window.matchMedia("(pointer: coarse) and (max-width: 1023px)").matches;
    (touch ? panelRef.current : inputRef.current)?.focus({ preventScroll: true });
  }, [fetchIndex]);

  const closeFinder = useCallback(() => {
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
  }, []);

  // The dialog's close event (Escape, Close, a chosen result, the faded page) lands here.
  const onDialogClose = useCallback(() => {
    setOpen(false);
    if (savedOverflow.current !== null) {
      document.documentElement.style.overflow = savedOverflow.current;
      savedOverflow.current = null;
    }
    triggerRef.current?.focus({ preventScroll: true });
  }, []);

  // "/" opens the finder unless the visitor is typing somewhere or another dialog is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (isTypingTarget(event.target) || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      openFinder();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openFinder]);

  // A navigation by any route (Back while open, a chosen result) closes it.
  useEffect(() => {
    closeFinder();
  }, [pathname, closeFinder]);

  // Leaving the page with the finder open must not leave the page unscrollable.
  useEffect(
    () => () => {
      if (savedOverflow.current !== null) document.documentElement.style.overflow = savedOverflow.current;
    },
    [],
  );

  const trimmed = query.trim();
  const { rows, playerTotal, liveCount, today } = useMemo(() => {
    const etToday = open ? slateDateAt(new Date()) : "";
    const games = mergeGames(load.index?.games ?? [], slate);
    const found = trimmed
      ? find({ teams: TEAMS, players: load.index?.players ?? [], games, pages: PAGES, gameHref, playerHref }, trimmed)
      : { rows: idleRows({ games, gameHref }), playerTotal: 0 };
    return { ...found, liveCount: games.filter((game) => game.state === "live").length, today: etToday };
  }, [trimmed, load, slate, open]);

  const shownPlayers = rows.filter((row) => row.kind === "player").length;
  const moreHref =
    trimmed && playerTotal > shownPlayers ? `/players?${new URLSearchParams({ q: trimmed, min: "0" })}` : null;
  const activeIndex = rows.length ? Math.min(active, rows.length - 1) : -1;
  const loading = load.state === "loading" || load.state === "idle";

  // Keep the active result in view while arrowing through a long list.
  useEffect(() => {
    if (activeIndex < 1) return;
    document.getElementById(optionId(activeIndex))?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const onInputKey = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!rows.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((activeIndex + step + rows.length) % rows.length);
    } else if (event.key === "Enter") {
      if (activeIndex < 0) return;
      event.preventDefault();
      const { href } = rows[activeIndex];
      if (event.metaKey || event.ctrlKey) {
        window.open(href, "_blank", "noopener");
        return;
      }
      closeFinder();
      signalNavigationStart();
      router.push(href);
    }
  };

  // A plain click on a link in the panel: the link navigates, the finder closes. Modified
  // clicks (new tab or window) leave it open.
  const onLinkClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    closeFinder();
  };

  let label = "";
  if (trimmed) label = rows.length ? `${rows.length} ${rows.length === 1 ? "result" : "results"}` : "";
  else if (rows.length) label = liveCount === 0 ? "Next up" : rows.length > liveCount ? "Live now, then next up" : "Live now";
  else if (loading) label = "Loading games…";

  const row = (found: FoundRow) => {
    switch (found.kind) {
      case "team":
        return (
          <>
            <span className="ss-logos">
              <TeamLogo teamId={found.team.id} size={28} />
            </span>
            <b>{found.team.name}</b>
            <span className="ss-sub" />
            <span className="ss-value">{load.index?.records[found.team.id] ?? ""}</span>
          </>
        );
      case "game":
        return (
          <>
            <span className="ss-logos">
              <TeamLogo teamId={found.game.awayId} size={28} />
              <TeamLogo teamId={found.game.homeId} size={28} />
            </span>
            <b>
              <span className="ss-long">{`${teamDisplay(found.game.awayId).shortName} at ${teamDisplay(found.game.homeId).shortName}`}</span>
              <span className="ss-short" aria-hidden="true">{`${teamDisplay(found.game.awayId).code} at ${teamDisplay(found.game.homeId).code}`}</span>
            </b>
            <span className="ss-sub" />
            <span className="ss-value">{gameValue(found.game, today)}</span>
          </>
        );
      case "player": {
        const team = teamDisplay(found.player.team);
        return (
          <>
            <span className="ss-logos">
              <TeamLogo teamId={found.player.team} size={28} />
            </span>
            <b>{found.player.name}</b>
            <span className="ss-sub">
              <span className="ss-sub-name">{team.shortName}</span>
              <span className="ss-sub-code" aria-hidden="true">
                {team.code}
              </span>
            </span>
            <span className="ss-value">
              {found.player.points === null ? null : (
                <>
                  {found.player.points.toFixed(1)}
                  <span className="ss-long"> points</span>
                  <span className="ss-short" aria-hidden="true">
                    {" "}
                    pts
                  </span>
                </>
              )}
            </span>
          </>
        );
      }
      case "page":
        return (
          <>
            <span className="ss-logos" />
            <b>{found.page.name}</b>
            <span className="ss-sub" />
            <span className="ss-value">Page</span>
          </>
        );
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openFinder}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="/"
        className="mast-btn"
      >
        <SearchGlyph size={18} />
        <span className="mast-word-wide">Search</span>
        <span className="mast-word-narrow">Menu</span>
      </button>
      <dialog
        ref={dialogRef}
        className="ss"
        aria-labelledby={TITLE_ID}
        onClose={onDialogClose}
        onClick={(event) => {
          // A click on the faded page lands on the dialog itself, never on the panel.
          if (event.target === event.currentTarget) closeFinder();
        }}
      >
        <div ref={panelRef} tabIndex={-1} className="ss-panel">
          <h2 id={TITLE_ID} className="sr-only">
            Search 548
          </h2>
          <div className="ss-bar">
            <div className="pp-container ss-bar-in">
              <SearchGlyph size={24} />
              <input
                ref={inputRef}
                className="ss-input"
                type="text"
                role="combobox"
                aria-label="Team, player or game"
                aria-autocomplete="list"
                aria-expanded={rows.length > 0}
                aria-controls={LIST_ID}
                aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
                aria-describedby={HELP_ID}
                placeholder="Team, player or game"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                maxLength={60}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                onKeyDown={onInputKey}
              />
              <button type="button" className="mast-btn" onClick={closeFinder}>
                <CloseGlyph />
                Close
              </button>
            </div>
          </div>
          <p id={HELP_ID} className="sr-only">
            Type a team&apos;s city, nickname or abbreviation, any part of a player&apos;s name, or both teams of a game.
            Results appear as you type.
          </p>
          <div className="pp-container ss-body">
            {open && !trimmed ? <NavLinks place="menu" onSelect={onLinkClick} /> : null}
            <div className="ss-found">
              {label ? <p className="ss-label">{label}</p> : null}
              <div id={LIST_ID} role="listbox" aria-label={trimmed ? "Results" : "Games"}>
                {open
                  ? rows.map((found, index) => (
                      <SiteLink
                        key={found.key}
                        id={optionId(index)}
                        role="option"
                        aria-selected={index === activeIndex}
                        tabIndex={-1}
                        href={found.href}
                        className="ss-row"
                        onClick={onLinkClick}
                        onMouseMove={() => {
                          if (index !== activeIndex) setActive(index);
                        }}
                      >
                        {row(found)}
                      </SiteLink>
                    ))
                  : null}
              </div>
              {moreHref ? (
                <p className="ss-more">
                  <SiteLink href={moreHref} className="v-link" onClick={onLinkClick}>
                    {`All ${playerTotal} players matching “${trimmed}”`}
                  </SiteLink>
                </p>
              ) : null}
              {trimmed && !rows.length && !loading && load.state !== "error" ? (
                <p className="ss-nil">No team, player or game by that name.</p>
              ) : null}
              {trimmed && loading ? <p className="ss-label">Loading players…</p> : null}
              {load.state === "error" ? (
                <p className="ss-label">
                  Players and games could not be loaded.{" "}
                  <button type="button" className="v-link" onClick={fetchIndex}>
                    Try again
                  </button>
                </p>
              ) : null}
            </div>
            <p className="ss-hint" aria-hidden="true">
              Arrow keys move, Enter opens
            </p>
            {open && !trimmed ? <FreshnessLine iso={stamp} delivery={delivery} /> : null}
          </div>
          <p role="status" className="sr-only">
            {!trimmed
              ? ""
              : rows.length
                ? `${label}. Use the up and down arrow keys to choose, Enter to open.`
                : loading
                  ? ""
                  : "No team, player or game by that name."}
          </p>
        </div>
      </dialog>
    </>
  );
}
