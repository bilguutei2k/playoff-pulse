// Every sentence the rankings page prints about its team ratings, in one place, so
// tests/ratings-claims.test.ts can hold them to docs/claims-ledger.md ("548 rating on the
// Elo scale"). Numbers come from src/lib/view/ratings.ts. The front page's own sentences are
// in front-copy.ts.

import type { PastTeam, PastTeams } from "@/lib/elo/past-teams";
import { ELO_AVERAGE, ELO_PER_POINT } from "@/lib/elo/scale";
import type { SeasonPhase } from "@/lib/season/types";
import { formatShortDay } from "@/lib/utils/dates";
import type { PastTeamsView } from "@/lib/view/past-teams";
import type { RatingsRow, RatingsView, TeamCost } from "@/lib/view/ratings";
import { formatEloChange } from "@/lib/view/rating-format";
import { ordinal, teamDisplay } from "@/lib/view/teams";

export const RATINGS_TITLE = "Team ratings";

export const RANKINGS_DESCRIPTION =
  "All 30 NBA teams ranked by the 548 rating, at full strength and with current injuries, with a classic Elo rating beside it and past champions to compare them with. Then the 548 Top 20 players, an editorial ranking.";

export const RANKINGS_INTRO =
  "All 30 teams in order of their 548 rating, updated as games finish, and past champions to compare them with. Then the 548 Top 20: the players you would most want for a playoff series.";

export const RATINGS_INTRO = `How good each team is, on the Elo scale: ${ELO_AVERAGE} is an average team at full strength, and ${ELO_PER_POINT} points here is one point per game. It is the rating 548's forecasts start from, on a scale many readers already know.`;

export const LEGEND = {
  full: "Full strength",
  now: "Now",
  /** Follows `now` from 640 px; the note under the table says it at every width. */
  nowDetail: ", with current absences",
  range: "Likely range",
} as const;

export const RATING_HINT = `The 548 rating at full strength: the model's estimate of the team with everyone available, updated as games finish. ${ELO_AVERAGE} is an average team and ${ELO_PER_POINT} points is one point per game. In grey, the same rating in points per game.`;

export const NOW_HINT =
  "The rating with current absences taken off, as the season odds count them; in grey, what they take off. A team's next game can count other absences once its NBA injury report is filed; its team page shows that game's number.";

export const rangeLabel = (elo: number, band: number) => `likely range ${elo - band} to ${elo + band}`;

/** What a team's marks on the chart say, for screen readers. */
export function stripLabel({ elo, band, eloNow }: Pick<RatingsRow, "elo" | "band" | "eloNow">): string {
  return [`Rating ${elo}`, band === null ? null : rangeLabel(elo, band), eloNow === null ? null : `now ${eloNow}`].filter(Boolean).join(", ");
}

export function change7Hint(since: string | null): string {
  return since ? `Change in the full-strength rating since ${formatShortDay(since)}.` : "Not available yet: it needs a rating published a week ago.";
}

export function seasonHint(since: string): string {
  return `The full-strength rating as published each day since ${formatShortDay(since)}. Every line has the same scale, centered on the team's own range, so a steeper line is a bigger move. When the published model changed, the line carries that change too.`;
}

export const CLASSIC_HINT =
  "FiveThirtyEight's NBA Elo formula, started from its 2014-15 ratings and continued by 548 with every final score since. It does not adjust for injuries or who played. In grey, its rank.";

export const TITLE_HINT = "Chance of winning the championship";

/** A note under the table: a bold lead-in, then the text. */
export type RatingsNote = { lead: string; text: string };

/** The notes that apply to today's numbers; one whose numbers are missing is left out. */
export function ratingsNotes(view: Pick<RatingsView, "band" | "pairGap" | "modeled" | "nowAverage" | "cost">): RatingsNote[] {
  const notes: RatingsNote[] = [];
  const { band, pairGap, modeled, nowAverage, cost } = view;
  if (band && pairGap !== null) {
    const width = band.low === band.high ? `±${band.low}` : `±${band.low} to ±${band.high}`;
    notes.push({
      lead: "The likely range",
      text: `shows how sure the model is: about two chances in three that a team's true strength, against the league average, lies inside it. Today it is ${width} points (one standard deviation), so teams within about ${pairGap} points of each other are not reliably ordered.`,
    });
  }
  if (modeled && nowAverage !== null && cost) {
    // A no-break space keeps a charge on the same line as its team.
    const charge = ({ elo, code }: TeamCost) => `${formatEloChange(elo)}\u00a0(${code})`;
    const spread = `from ${charge(cost.least)} to ${charge(cost.most)} today`;
    notes.push({
      lead: "Now",
      text: `takes off the points the season odds count for players currently out, ${spread}. Full strength is a hypothetical for every team, so the league average now is ${nowAverage}, not ${ELO_AVERAGE}. A team's next game can count other absences once its NBA injury report is filed; its team page shows that game's number.`,
    });
  }
  notes.push({
    lead: "Not game odds.",
    text: "The rating is the model's estimate, not a measurement. The Elo scale is for display only: no forecast changes with it. 548 does not compute game odds from this number; a game's forecast uses the rating in points per game, and also counts home court, rest and the injury report.",
  });
  return notes;
}

/** The note on Classic Elo; the page adds the credit (ClassicEloCredit), which has links. */
export const CLASSIC_NOTE: RatingsNote = {
  lead: "Classic Elo",
  text: "moves only with final scores. It does not know who played, and it is not a 548 forecast: it is not sealed or scored here.",
};

/** What the small grey figures are. */
export function greyKey({ modeled }: Pick<RatingsView, "modeled">): string {
  return `In grey: the rating in points per game${modeled ? ", and what current absences take off" : ""}.`;
}

/** Under the table on phones, where the headings have no room for their hints. */
export function phoneKey(view: Pick<RatingsView, "modeled" | "change7Since">): string {
  const grey = greyKey(view);
  return view.change7Since ? `${grey} 7 days is the change since ${formatShortDay(view.change7Since)}.` : grey;
}

/** Under the table below 1024 px: where to find the columns it leaves out. */
export function narrowNote(view: Pick<RatingsView, "classicShown">): string {
  const elsewhere = "Each team's page has its title odds and its rating over time.";
  return view.classicShown ? `${elsewhere} Classic Elo shows on wider screens.` : elsewhere;
}

export const PAST_TITLE = "Past teams";

export function pastIntro({ first }: Pick<PastTeamsView, "first">): string {
  return `Each season's champion and highest-rated team since ${first}, and a few famous teams from before, rated afterwards by 548's method at the end of their regular season. Today's highest- and lowest-rated teams are shaded.`;
}

/** Follows the ratings' own intro at the top of the page; the page links "past teams". */
export function championLine({ champions }: Pick<PastTeamsView, "champions">): string {
  return `The last ${champions.seasons} champions averaged ${champions.average} at the end of the regular season`;
}

/** The levels above the table, each averaged over the listed seasons. */
export const PAST_AVERAGE_LABELS: ReadonlyArray<{ key: keyof PastTeams["averages"]; label: string }> = [
  { key: "highest", label: "Highest-rated team" },
  { key: "champion", label: "Champion" },
  { key: "playoffs", label: "Playoff team" },
  { key: "missed", label: "Missed the playoffs" },
];

/** What a famous team's season is remembered for, where its last series does not say it. By season and team id. */
const REMEMBERED_FOR: Record<string, string> = {
  "2013-14": "Champions, with 27 straight wins",
  "2016-9": "Lost the Finals from 3–1 up",
  "2016-5": "Champions, from 3–1 down",
  "2016-20": "Missed the playoffs; started 0–18",
  "2017-9": "Champions, 16–1 in the playoffs",
};

/** How a past team's season ended: "Champions, 4–2 over the Suns". */
export function pastEnding({ season, teamId, ending }: Pick<PastTeam, "season" | "teamId" | "ending">): string {
  const remembered = REMEMBERED_FOR[`${season}-${teamId}`];
  if (remembered) return remembered;
  if (!ending) return "Missed the playoffs";
  const opponent = teamDisplay(ending.opponentId).shortName;
  if (ending.wins > ending.losses) return `Champions, ${ending.wins}–${ending.losses} over the ${opponent}`;
  const lost = {
    "first-round": "Lost in round one",
    "conference-semifinal": "Lost in round two",
    "conference-final": `Lost the ${teamDisplay(teamId).conference} finals`,
    finals: "Lost the Finals",
  }[ending.round];
  return `${lost}, ${ending.losses}–${ending.wins} to the ${opponent}`;
}

/** The same column for a team of today. */
export function todayEnding(phase: SeasonPhase): string {
  return phase === "complete" ? "Season complete" : "Season in progress";
}

/** Under each average: how many of today's teams rate above it. */
export function aboveToday(teams: number): string {
  return `${teams === 0 ? "No team" : teams === 1 ? "1 team" : `${teams} teams`} above it today`;
}

export const PAST_LEGEND = {
  before: "End of the regular season",
  after: "After the playoffs",
  rank: "Rank among that season's 30",
} as const;

/** The notes under the past teams. */
export function pastNotes({ champions, rise, pairGap }: Pick<PastTeamsView, "champions" | "rise" | "pairGap">): RatingsNote[] {
  const others = champions.first < champions.seasons ? ` The other champions ranked as low as ${ordinal(champions.lowestRank)}.` : "";
  return [
    {
      lead: "Each season is its own league.",
      text: `${ELO_AVERAGE} is the average team of that season, so a rating says how far a team stood above the league it played in, not who would win across years.`,
    },
    {
      lead: "Champions are not always first.",
      text: `The highest-rated team at the end of the regular season won ${champions.first} of the last ${champions.seasons} titles.${others} The biggest rise in the playoffs is the ${rise.season} ${teamDisplay(rise.teamId).shortName}', from ${rise.from} to ${rise.to}.`,
    },
    {
      lead: "Not published at the time.",
      text: `These come from the method behind today's ratings, run over every game since 2004-05. It counts missing players wherever box scores exist. Teams within about ${pairGap} points of each other are not reliably ordered.`,
    },
  ];
}
