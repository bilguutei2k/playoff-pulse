import { DateJump } from "@/components/live/DateJump";
import { WeekStrip } from "@/components/ui/WeekStrip";
import { getDaySeals, getLiveState, getSeasonGames } from "@/lib/live-data/published";
import { sealsByGame } from "@/lib/season/live-state";
import { displayedSeal } from "@/lib/season/slate";
import type { DayGame } from "@/lib/view/day";
import type { SeasonGame } from "@/lib/season/types";
import { addDays } from "@/lib/season/dates";
import { dayHref } from "@/lib/view/day-nav";
import { mergeSeals } from "@/lib/view/seals";
import { weekStart, weekStrip } from "@/lib/view/week-strip";

export { dayHref };

/** The time of this response, for what to call today. */
const renderTime = () => new Date().toISOString();

/**
 * The week strip on the day pages, loaded: seven days with a mark for each game, from the games
 * store and each finished day's seals. `games` are the shown day's own, fresher than the store
 * while they are being played, so tonight's marks fill in as the finals do.
 *
 *   <DateStrip selected={view.etDate} today={view.todayEtDate} games={view.games} />
 */
export async function DateStrip({
  selected,
  today,
  games: shown = [],
}: {
  selected: string;
  today: string;
  games?: ReadonlyArray<Pick<SeasonGame, "id" | "etDate" | "tipUtc" | "status" | "homeScore" | "awayScore"> & Pick<DayGame, "finalSealUnknown">>;
}) {
  const start = weekStart(selected, today);
  const week = Array.from({ length: 7 }, (_, index) => addDays(start, index));
  const [state, season] = await Promise.all([getLiveState(), getSeasonGames()]);
  const fresh = new Map(shown.map((game) => [game.id, game]));
  const games = season.filter((game) => week.includes(game.etDate)).map((game) => fresh.get(game.id) ?? game);
  // Only days with a final to judge read their seals: at most the past days of one week.
  const judged = week.filter((day) => games.some((game) => game.etDate === day && game.status === "final"));
  const seals = mergeSeals(state.seals, sealsByGame((await Promise.all(judged.map((day) => getDaySeals(day)))).flat(), week[0], week[6]));
  const sealed: Record<string, number> = {};
  for (const game of games) {
    const seal = displayedSeal(seals[game.id], state);
    // A copy older than the tip may lack the seal that is scored: no mark for or against it.
    if (seal && !fresh.get(game.id)?.finalSealUnknown) sealed[game.id] = seal.homeWinProbability;
  }
  const dates = season.flatMap((game) => (game.status === "canceled" ? [] : [game.etDate])).sort();
  const first = dates[0] ?? selected;
  const last = dates.at(-1) ?? selected;
  return (
    <WeekStrip
      week={weekStrip({ selected, today, nowIso: renderTime(), games, sealed, first, last })}
      jump={<DateJump selected={selected} today={today} first={first} last={last} />}
    />
  );
}
