"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { ordinal, teamHref } from "@/lib/view/teams";

export type SkylineSeat = {
  teamId: string;
  name: string;
  place: number;
  elo: number;
  eloNow: number | null;
  /** "1367 now, 1559 at full strength". */
  said: string;
  /** The column's top, in percent of the plot. */
  top: number;
};

/**
 * Pointing at the front page's skyline, and nothing else: the columns, the logos and the tables
 * are printed on the server and passed in. One team at a time is lit, from wherever it is
 * pointed at: its column, its logo or its row. Everything that belongs to the team in place i
 * carries `data-i={i}`; the lit ones get `data-on`, and v-front.css does the rest.
 *
 * A mouse shows a tag and a click opens the team. A finger picks a team by tap or drag, and the
 * line under the field, which is a link, says which. The keyboard has one stop, a slider over
 * the teams: arrows move, Enter opens, Escape puts it away.
 */
export function FrontSkyline({
  teams,
  plot,
  strip,
  children,
}: {
  teams: readonly SkylineSeat[];
  plot: React.ReactNode;
  strip: React.ReactNode;
  children: React.ReactNode;
}) {
  const [at, setAt] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const pressed = useRef<{ mouse: boolean; before: number | null }>({ mouse: false, before: null });
  const team = teams[at ?? 0];

  useEffect(() => {
    if (at === null) return;
    const lit = root.current?.querySelectorAll(`[data-i="${at}"]`) ?? [];
    lit.forEach((element) => element.setAttribute("data-on", ""));
    const away = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== "mouse" && !root.current?.contains(event.target as Node)) setAt(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAt(null);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      lit.forEach((element) => element.removeAttribute("data-on"));
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [at]);

  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width > 0) setAt(Math.max(0, Math.min(teams.length - 1, Math.floor(((event.clientX - box.left) / box.width) * teams.length))));
  };
  const seatOf = (target: EventTarget) => {
    const seat = (target as Element).closest<HTMLElement>("[data-i]");
    return seat ? Number(seat.dataset.i) : null;
  };
  // The first columns' tags keep to the left of the plot, the last ones' to its right.
  const lean = at === null || (at >= 4 && at < teams.length - 5) ? "-50%" : at < 4 ? "-22px" : "calc(-100% + 22px)";

  return (
    <div ref={root} className="fr-sky" data-pick={at === null ? undefined : ""}>
      <div className="fr-field v-bleed">
        <div className="fr-plot">
          {plot}
          <div
            className="v-point fr-point"
            onPointerDown={(event) => {
              pressed.current = { mouse: event.pointerType === "mouse", before: at };
              point(event);
            }}
            onPointerMove={point}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") setAt(null);
            }}
            // The finger was scrolling the page: whatever it had picked before still stands.
            onPointerCancel={() => setAt(pressed.current.before)}
            onClick={(event) => {
              if (!pressed.current.mouse) return;
              // A click made here does not carry the keys: open the new tab itself, as the search does.
              if (event.metaKey || event.ctrlKey) window.open(teamHref(team.teamId), "_blank", "noopener");
              else link.current?.click();
            }}
          >
            {at === null ? null : (
              <span className="fr-over" aria-hidden>
                <span className="v-point-tip fr-tip" style={{ left: `${((at + 0.5) / teams.length) * 100}%`, bottom: `calc(${team.top}% + 28px)`, translate: lean }}>
                  {team.name} <span>{team.said}</span>
                </span>
              </span>
            )}
            <input
              type="range"
              className="v-point-range"
              min={1}
              max={teams.length}
              step={1}
              value={(at ?? 0) + 1}
              aria-label="Team, in order of rating"
              aria-valuetext={`${ordinal(team.place)}, ${team.name}: ${team.said}`}
              onChange={(event) => setAt(Number(event.target.value) - 1)}
              onFocus={() => setAt(at ?? 0)}
              onBlur={() => setAt(null)}
              onKeyDown={(event) => {
                if (event.key === "Enter") link.current?.click();
              }}
            />
          </div>
        </div>
      </div>
      <div
        onPointerOver={(event) => {
          if (event.pointerType === "mouse") setAt(seatOf(event.target));
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setAt(null);
        }}
        // The line under the field is no seat: pressing it must not change where it leads.
        onFocus={(event) => setAt((now) => seatOf(event.target) ?? now)}
        onBlur={() => setAt(null)}
      >
        <div className="pp-container">
          {strip}
          <SiteLink ref={link} href={teamHref(team.teamId)} className="fr-read" aria-hidden tabIndex={-1}>
            <span className="v-gray v-num">{team.place}</span>
            <TeamLogo teamId={team.teamId} size={28} />
            <b>{team.name}</b>
            {team.eloNow === null ? null : (
              <span>
                <b className="v-num">{team.eloNow}</b> now
              </span>
            )}
            <span className="fr-read-full">
              <b className="v-num">{team.elo}</b>
              {"\u00a0full strength"}
            </span>
          </SiteLink>
        </div>
        {children}
      </div>
    </div>
  );
}
