// What /how-it-works shows around the sum of src/lib/season/how-sum.ts: which two teams it opens
// with, what the address holds, the words beside each step, and one finished game told from its
// first seal to its score. Which game that is follows a rule, never a choice (`sealedExample`).
// No forecasting here. The words follow docs/claims-ledger.md. Tests: tests/how-page.test.ts.

import { ELO_PER_POINT, eloRounded } from "@/lib/elo/scale";
import { addDays, daysBetween } from "@/lib/season/dates";
import type { HowChoice, HowInputs, HowStep, HowSum } from "@/lib/season/how-sum";
import { backToBackFromDates, morningSeal, scoredSeal, sealKindOf, teamGameDatesAround } from "@/lib/season/live-state";
import { teamIndex } from "@/lib/season/teams";
import type { SealRow, SeasonGame } from "@/lib/season/types";
import { formatLongDay, formatShortDay } from "@/lib/utils/dates";
import { favoriteIn, splitPercents } from "@/lib/view/card";
import { gameBrier } from "@/lib/view/record";
import { teamBySlug, teamDisplay } from "@/lib/view/teams";

type Teams = { awayId: string; homeId: string };

const weekday = (etDate: string) => formatLongDay(etDate).split(",")[0];
const name = (teamId: string) => teamDisplay(teamId).shortName;
const code = (teamId: string) => teamDisplay(teamId).code;

/* ---- The game it opens with -------------------------------------------------------------- */

export type HowDay = {
  /** The day the sum is priced for: the next one with a game still to tip, else the state's own. */
  etDate: string;
  /** The day before it, for who played: "Monday", whether that day is behind the published state, and the teams already done that day. */
  night: { day: string; past: boolean; done: string[] };
  /** The teams with a game that night. */
  tired: string[];
  opens: Teams;
};

/**
 * The next day with a game still to tip, and that day's first game in which one team is on a
 * back-to-back and the other is not, so that every step has something to do; else its first game
 * to tip. With no game ahead, the two highest-rated teams, the higher one at home.
 */
export function howDay(
  games: readonly SeasonGame[],
  slateEtDate: string,
  ratings: ReadonlyArray<{ teamId: string; rating: number }>,
  now: string,
): HowDay {
  const ahead = games.filter((game) => game.status === "scheduled" && !game.neutral && Date.parse(game.tipUtc) > Date.parse(now));
  const etDate = ahead.reduce<string | null>((first, game) => (first === null || game.etDate < first ? game.etDate : first), null) ?? slateEtDate;
  const dates = teamGameDatesAround(games, etDate);
  const tired = Object.keys(dates).filter((teamId) => backToBackFromDates(dates[teamId], etDate));
  const day = ahead
    .filter((game) => game.etDate === etDate)
    .sort((a, b) => Date.parse(a.tipUtc) - Date.parse(b.tipUtc) || a.id.localeCompare(b.id));
  const first = day.find((game) => tired.includes(game.awayId) !== tired.includes(game.homeId)) ?? day.at(0);
  const [best, second] = [...ratings].sort((a, b) => b.rating - a.rating);
  const before = addDays(etDate, -1);
  return {
    etDate,
    night: {
      day: weekday(before),
      past: before < slateEtDate,
      done: games.filter((game) => game.etDate === before && game.status === "final").flatMap((game) => [game.awayId, game.homeId]),
    },
    tired,
    opens: first ? { awayId: first.awayId, homeId: first.homeId } : { awayId: second.teamId, homeId: best.teamId },
  };
}

/* ---- The address -------------------------------------------------------------------------- */

const SWITCHES = ["court", "rest", "injuries"] as const;

/** `?away=TOR&home=MEM&rest=off`. One team alone keeps its side; anything unreadable falls back to the teams the page opens with. */
export function parseHow(search: string, opens: Teams): HowChoice {
  const params = new URLSearchParams(search);
  const team = (key: string) => teamBySlug((params.get(key) ?? "").trim())?.id ?? null;
  const other = (id: string, first: string, second: string) => (id === first ? second : first);
  const home = team("home");
  const away = team("away") === home ? null : team("away");
  const on = (key: (typeof SWITCHES)[number]) => (params.get(key) ?? "").trim().toLowerCase() !== "off";
  return {
    awayId: away ?? (home ? other(home, opens.awayId, opens.homeId) : opens.awayId),
    homeId: home ?? (away ? other(away, opens.homeId, opens.awayId) : opens.homeId),
    court: on("court"),
    rest: on("rest"),
    injuries: on("injuries"),
  };
}

/** Always both teams, because the ones the page opens with change from day to day. */
export function serializeHow(choice: HowChoice): string {
  const off = SWITCHES.filter((key) => !choice[key]).map((key) => `&${key}=off`);
  return `?away=${code(choice.awayId)}&home=${code(choice.homeId)}${off.join("")}`;
}

/** Another team on one side; picking the team on the other side swaps the two. */
export function pickTeam(choice: HowChoice, side: "awayId" | "homeId", teamId: string): HowChoice {
  const other = side === "awayId" ? "homeId" : "awayId";
  return teamId === choice[other] ? { ...choice, [side]: teamId, [other]: choice[side] } : { ...choice, [side]: teamId };
}

/* ---- The words beside the sum ------------------------------------------------------------- */

/** Arena cities that differ from the team's name for its place, by tricode. */
const CITIES: Record<string, string> = {
  GSW: "San Francisco",
  IND: "Indianapolis",
  LAC: "Inglewood",
  MIN: "Minneapolis",
  UTA: "Salt Lake City",
};

/** "In Memphis". */
export function wherePlayed({ homeId, court }: HowChoice): string {
  const home = teamDisplay(homeId);
  return court ? `In ${CITIES[home.code] ?? home.place}` : "Neutral floor";
}

/** Each step's heading. */
export const STEP_NAMES: Record<HowStep, string> = { ratings: "Ratings", court: "Home court", rest: "Rest", injuries: "Injuries" };

/** What a step counts, or what the game is without it. */
export function stepNote(step: HowStep, choice: HowChoice, inputs: HowInputs, night: HowDay["night"]): string {
  const { awayId, homeId } = choice;
  const rating = (teamId: string) => `${code(teamId)} ${eloRounded(inputs.mean[teamIndex(teamId)])}`;
  const out = (teamId: string) => `${inputs.out[teamIndex(teamId)].toFixed(1)}`;
  switch (step) {
    case "ratings":
      return `${rating(awayId)}, ${rating(homeId)}`;
    case "court":
      return choice.court ? `${name(homeId)} at home` : "Neutral floor";
    case "rest": {
      if (!choice.rest) return "Both rested";
      const tired = [awayId, homeId].filter((teamId) => inputs.tired.includes(teamId));
      const who = tired.length === 2 ? "Both" : tired.length === 1 ? name(tired[0]) : "Neither";
      const over = night.past || (tired.length > 0 && tired.every((teamId) => night.done.includes(teamId)));
      const verb = over ? "played" : who === "Neither" ? "plays" : "play";
      return `${who} ${verb} ${night.day}`;
    }
    case "injuries":
      return choice.injuries ? `${code(awayId)} missing ${out(awayId)}, ${code(homeId)} ${out(homeId)}` : "Everyone plays";
  }
}

/** The side the tile names and its whole percent; an even game names neither. */
export function tileSide(sum: Pick<HowSum, "homeWinProbability">, { awayId, homeId }: Teams): { code: string; percent: number } {
  return sealSide(sum, { awayId, homeId });
}

/** Under the sum: what day it stands for, its units, who is counted, and what it is not. */
export function sumNote(etDate: string): string {
  return (
    `A projection for a game on ${formatLongDay(etDate)}, never sealed or scored. The sum is in points; ${ELO_PER_POINT} rating points make one. ` +
    "Rest is who has a game the night before. Missing players are the ones each team's injury list counts for its next game, at the model's own estimate, not validated player by player; a sealed number keeps the report it was made with."
  );
}

/* ---- One game, from its first seal to its score ------------------------------------------- */

export type SealedExample = {
  gameId: string;
  etDate: string;
  awayId: string;
  homeId: string;
  tipUtc: string;
  awayScore: number;
  homeScore: number;
  /** The standing morning number, as reissued if it was. */
  morning: SealRow | null;
  final: SealRow | null;
  /** The one of the two that is scored. */
  scored: SealRow;
  brier: number;
};

/** The newest days with a final, newest first. */
export function finalDays(games: readonly SeasonGame[], most: number): string[] {
  const days = new Set(games.filter((game) => game.status === "final").map((game) => game.etDate));
  return [...days].sort().reverse().slice(0, most);
}

/**
 * Of one day's finals, the game the model was most wrong about, taken from the games that have both
 * a morning and a final seal when any has. `rows` are the day's seals, `version` the model's.
 */
export function sealedExample(finals: readonly SeasonGame[], rows: readonly SealRow[], version: string): SealedExample | null {
  const told = finals.flatMap((game): SealedExample[] => {
    const own = rows.filter((row) => row.gameId === game.id && row.modelVersion === version);
    const scored = scoredSeal(own);
    if (!scored || game.status !== "final" || game.homeScore === null || game.awayScore === null) return [];
    const { id: gameId, etDate, awayId, homeId, tipUtc, awayScore, homeScore } = game;
    return [
      {
        ...{ gameId, etDate, awayId, homeId, tipUtc, awayScore, homeScore, scored },
        morning: morningSeal(own),
        final: own.find((row) => sealKindOf(row) === "final") ?? null,
        brier: gameBrier(scored.homeWinProbability, homeScore > awayScore),
      },
    ];
  });
  const whole = ({ morning, final }: SealedExample) => Number(morning !== null && final !== null);
  return [...told].sort((a, b) => whole(b) - whole(a) || b.brier - a.brier || a.gameId.localeCompare(b.gameId)).at(0) ?? null;
}

export const isWhole = (example: SealedExample | null) => example !== null && example.morning !== null && example.final !== null;

type SealSide = { code: string; percent: number };

/** The side a seal favored and its whole percent; an exact 50% names neither. */
function sealSide({ homeWinProbability }: Pick<SealRow, "homeWinProbability">, { awayId, homeId }: Teams): SealSide {
  const favorite = favoriteIn(homeWinProbability);
  if (!favorite) return { code: "Even", percent: 50 };
  return { code: code(favorite.side === "home" ? homeId : awayId), percent: favorite.percent };
}

export type StoryStep = {
  key: "morning" | "final" | "tip" | "result" | "scored";
  /** The big word or number over the line. */
  head: string;
  /** The seal that is scored: a tile in place of the word. */
  tile: SealSide | null;
  /** Filled on the line: what counts. */
  counts: boolean;
  /** A moment to print as a Pacific time, or a word. */
  when: { at: string } | { word: string };
  note: string;
};

/** The five stops of the game's life. `periods` is how many it had, when known. */
export function sealStory(example: SealedExample, periods: number | null): StoryStep[] {
  const { morning, final, awayId, homeId, awayScore, homeScore, scored, brier } = example;
  const homeWon = homeScore > awayScore;
  const line = [`${code(awayId)} ${awayScore}`, `${code(homeId)} ${homeScore}`];
  const winner = splitPercents(scored.homeWinProbability)[homeWon ? "home" : "away"];
  const number = (seal: SealRow | null) => {
    const side = seal && sealSide(seal, example);
    return { head: side ? `${side.code} ${side.percent}%` : "No seal", tile: seal === scored ? side : null, counts: seal === scored };
  };
  // A seal made while an earlier game was still unfinished says so, here as everywhere.
  const early = (seal: SealRow) => (seal.inputsIncomplete ? " An earlier result was not in yet." : "");
  const overtimes = periods === null ? 0 : Math.max(0, periods - 4);
  return [
    {
      key: "morning",
      ...number(morning),
      when: morning ? { at: morning.issuedAt } : { word: "Morning" },
      note: !morning
        ? "This game has no morning seal."
        : morning.availabilityMissing
          ? `Morning seal, from ratings alone: no injury report could be used yet.${early(morning)}`
          : `Morning seal, from ratings and the injury report at that hour.${early(morning)}`,
    },
    {
      key: "final",
      ...number(final),
      when: final ? { at: final.issuedAt } : { word: "Before tip" },
      note: final
        ? `Final seal, in the hour before tip. This is the one that counts.${early(final)}`
        : "This game got no final seal, so its morning seal counts.",
    },
    { key: "tip", head: "Locked", tile: null, counts: false, when: { at: example.tipUtc }, note: "Tip. Nothing can be added or changed." },
    {
      key: "result",
      head: (homeWon ? line.reverse() : line).join(", "),
      tile: null,
      counts: false,
      when: { word: overtimes === 0 ? "Final" : overtimes === 1 ? "Final, overtime" : `Final, ${overtimes} overtimes` },
      note: `548 gave the winner ${winner}%.`,
    },
    {
      key: "scored",
      head: brier.toFixed(3),
      tile: null,
      counts: true,
      when: { word: "Scored" },
      note: "Brier: 0 is perfect, 0.25 is a coin flip. Added to the public ledger.",
    },
  ];
}

/** "Trail Blazers at Nets, Monday"; a game a week old or more has its date. */
export function exampleTitle({ awayId, homeId, etDate }: SealedExample, today: string): string {
  return `${name(awayId)} at ${name(homeId)}, ${daysBetween(etDate, today) < 7 ? weekday(etDate) : formatShortDay(etDate)}`;
}
