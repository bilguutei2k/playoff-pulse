import { AutoRefresh } from "@/components/live/AutoRefresh";
import { ScoreStrip } from "@/components/ui/ScoreStrip";
import { loadDayView, todayEtDate } from "@/lib/live-data/day-loader";
import { getSeasonGames } from "@/lib/live-data/published";
import type { DayView } from "@/lib/view/day";
import { scoreStrip } from "@/lib/view/score-strip";
import { todayWord } from "@/lib/view/week-strip";

/** The time of this response, for what to call today. */
const renderTime = () => new Date().toISOString();

/**
 * The score strip under the masthead. Today's games on most pages; when today has none, the
 * next game day's, with its date. A page about one game passes its day and the game, and the
 * strip shows that day with the game marked, on phones too:
 *
 *   <Ticker />
 *   <Ticker view={view} current={game.id} phone />
 *
 * Mounting it on a page that already loaded the day costs nothing more when it passes `view`.
 * While a game is live the page re-renders every minute so the scores move; pass
 * `refresh={false}` on a page that mounts its own <AutoRefresh />, or it would refresh twice.
 */
export async function Ticker({
  view: given,
  current = null,
  phone = false,
  refresh = true,
}: {
  view?: DayView;
  current?: string | null;
  phone?: boolean;
  refresh?: boolean;
} = {}) {
  const today = todayEtDate();
  const view = given ?? (await loadDayView(today));
  const word = todayWord(renderTime(), today);
  let strip = scoreStrip({ etDate: view.etDate, today, word, games: view.games, current });
  if (!strip && !given) {
    const ahead = (await getSeasonGames()).filter((game) => game.etDate > today && game.status === "scheduled");
    const next = ahead.reduce<string | null>((first, game) => (first === null || game.etDate < first ? game.etDate : first), null);
    if (next) strip = scoreStrip({ etDate: next, today, word, games: ahead.filter((game) => game.etDate === next), current });
  }
  if (!strip) return null;
  return (
    <>
      <ScoreStrip strip={strip} phone={phone} />
      {refresh && strip.live ? <AutoRefresh live /> : null}
    </>
  );
}
