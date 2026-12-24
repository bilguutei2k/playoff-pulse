// Filter state the injuries page keeps in the URL, so a view can be shared
// and Back restores the previous one. The server render does not read the query (a
// filter change stays client-side), so the server renders the defaults and the client
// applies the URL after hydration (src/components/live/useQueryState.ts). Parsing is
// forgiving: anything unknown falls back to its default and a malformed query renders the
// default view with no error. Serializing omits defaults, so the plain route stays the plain route. Teams
// travel as codes ("DET"), never as ESPN ids. Tests: tests/view-filters.test.ts.

import type { StatusFilterKey } from "@/lib/view/players";
import { teamDisplay } from "@/lib/view/teams";

export type TeamOption = { id: string; code: string };

/** Status filters as they read in a link. */
export const STATUS_SLUGS: Record<StatusFilterKey, string> = {
  O: "out",
  D: "doubtful",
  Q: "questionable",
  P: "probable",
  missed: "missed",
};

const STATUS_KEYS = Object.keys(STATUS_SLUGS) as StatusFilterKey[];

function teamIdFor(code: string | null, teams: ReadonlyArray<TeamOption>): string | null {
  if (!code) return null;
  const wanted = code.trim().toLowerCase();
  return teams.find((team) => team.code.toLowerCase() === wanted)?.id ?? null;
}

function teamCodeFor(id: string, teams: ReadonlyArray<TeamOption>): string | null {
  return teams.find((team) => team.id === id)?.code ?? null;
}

function withQuestionMark(params: URLSearchParams): string {
  const text = params.toString();
  return text ? `?${text}` : "";
}

// ---------------------------------------------------------------------------
// Injuries: team and status.

export type InjuriesQuery = { team: string; status: StatusFilterKey | "all" };

export const INJURIES_DEFAULT: InjuriesQuery = { team: "all", status: "all" };

export function parseInjuriesQuery(search: string, teams: ReadonlyArray<TeamOption>): InjuriesQuery {
  const params = new URLSearchParams(search);
  const slug = (params.get("status") ?? "").trim().toLowerCase();
  return {
    team: teamIdFor(params.get("team"), teams) ?? INJURIES_DEFAULT.team,
    status: STATUS_KEYS.find((key) => STATUS_SLUGS[key] === slug) ?? INJURIES_DEFAULT.status,
  };
}

export function serializeInjuriesQuery(query: InjuriesQuery, teams: ReadonlyArray<TeamOption>): string {
  const params = new URLSearchParams();
  const code = query.team === "all" ? null : teamCodeFor(query.team, teams);
  if (code) params.set("team", code);
  if (query.status !== "all") params.set("status", STATUS_SLUGS[query.status]);
  return withQuestionMark(params);
}

/** "/injuries?team=DET": the injuries page with one team preselected. */
export function injuriesHref(teamId: string): string {
  return `/injuries?team=${encodeURIComponent(teamDisplay(teamId).code)}`;
}
