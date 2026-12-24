import { GameByGame, HowToRead } from "@/components/games/DayDetails";
import { DayLead } from "@/components/games/DayLead";
import { MovedPanel, NextDayPanel, RecordPanel, TitleRacePanel } from "@/components/games/DayPanels";
import { DayTile, Wall, WallKey, type WallLines } from "@/components/games/DayWall";
import { SiteLink } from "@/components/layout/SiteLink";
import { AutoRefresh } from "@/components/live/AutoRefresh";
import { DateStrip } from "@/components/live/DateStrip";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { Note, Notice } from "@/components/ui/Note";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { loadDayView, loadLastResults } from "@/lib/live-data/day-loader";
import { loadFlows } from "@/lib/live-data/flow-loader";
import { getGameCountsByDate, getGameFlows, getLiveState, getOddsHistory, getSeasonGames, getSeasonLedger } from "@/lib/live-data/published";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_PUBLISH_ET_DATE, isV2mPublished } from "@/lib/season/params-v2m-publish";
import { PROJECTION_WITH_INJURIES_LABEL } from "@/lib/season/projections";
import type { SeasonGame } from "@/lib/season/types";
import { formatLongDay, formatShortDay, pacificZoneOfAll } from "@/lib/utils/dates";
import type { DayGame, DayView } from "@/lib/view/day";
import { dayDefinitions, dayNote, dayTitleShort, gamesTitle, lastNight } from "@/lib/view/day-copy";
import { leadGame } from "@/lib/view/day-lead";
import { dayMoves } from "@/lib/view/day-moves";
import { dayHref, nearestGameDay } from "@/lib/view/day-nav";
import { recordBlock } from "@/lib/view/day-record";
import { daySummary } from "@/lib/view/day-summary";
import { detailRow, hasLine, kindsInUse, knownSeals, wallTile } from "@/lib/view/day-wall";
import { SCORES_NOTICE } from "@/lib/view/how-to-read";
import { basisSummary } from "@/lib/view/injury-report";
import { oddsChartData, type ChartSeries } from "@/lib/view/odds-chart";
import { PROJECTION_LABEL } from "@/lib/view/projection";
import { versionLedger } from "@/lib/view/record";
import { recordsThrough, teamLines } from "@/lib/view/teams";

/**
 * The day's lines, in two parts: finals whose scores the job stored are read now, and what only
 * ESPN can answer (games under way, a final not stored yet) is a promise the charts wait for, so
 * the page never does.
 */
async function dayLines(view: DayView): Promise<WallLines> {
  const games = view.games.filter(hasLine);
  if (games.length === 0) return { ready: {}, pending: null, pendingIds: new Set() };
  const stored = (await getGameFlows(view.etDate)) ?? {};
  const kept = (game: DayGame) => {
    const line = stored[game.id];
    return game.status === "final" && line !== undefined && line.homeScore === game.homeScore && line.awayScore === game.awayScore;
  };
  const ready = await loadFlows(view, { ids: games.filter(kept).map((game) => game.id) });
  // Only today's and yesterday's missing lines are asked for; an older day's wait for the job.
  const recent = view.kind === "today" || Date.parse(view.todayEtDate) - Date.parse(view.etDate) <= 86_400_000;
  const missing = recent ? games.filter((game) => !kept(game)).map((game) => game.id) : [];
  return {
    ready,
    pending: missing.length > 0 ? loadFlows(view, { ids: missing }) : null,
    pendingIds: new Set(missing),
  };
}

/** The title race as it stood at the end of a past day. */
const through = (series: ChartSeries, etDate: string): ChartSeries => {
  const days = series.dates.filter((date) => date <= etDate).length;
  return { ...series, dates: series.dates.slice(0, days), values: series.values.slice(0, days) };
};

/** A coming day in short: how many games and when the first tips. */
function firstOf(games: readonly SeasonGame[], etDate: string | null) {
  const tips = games.filter((game) => game.etDate === etDate && game.status !== "canceled").map((game) => game.tipUtc);
  return etDate === null || tips.length === 0 ? null : { etDate, games: tips.length, firstTipUtc: tips.sort()[0] };
}

/** Footnotes under the wall: what the day's numbers rest on, where the tiles do not say it. */
function WallNotes({ view }: { view: DayView }) {
  const forecasts = view.games.flatMap((game) => (game.forecast && !game.missed ? [game.forecast] : []));
  const testing = V2M_PUBLISH_ET_DATE !== null && !isV2mPublished(view.etDate) && forecasts.some((forecast) => forecast.modelVersion === V2M_MODEL_VERSION);
  const beforeInjuries = forecasts.filter((forecast) => forecast.absencePoints === null);
  const projections = view.games.flatMap((game) => (game.projection ? [game.projection] : []));
  const withInjuries = projections.filter((projection) => projection.withInjuries);
  return (
    <>
      {view.kind === "today" && forecasts.some((forecast) => forecast.source === "provisional") ? (
        <Note>
          Until the morning run seals a game, its tile shows a provisional number from the latest ratings and published
          absences. Provisional numbers are labeled and never scored.
        </Note>
      ) : null}
      {withInjuries.length > 0 ? (
        <Note>
          {PROJECTION_WITH_INJURIES_LABEL} {basisSummary(withInjuries.map((projection) => projection.basis), view.etDate)} Projections
          are never compared with the market. Every team&apos;s list is on the <SiteLink href="/injuries">injury report</SiteLink>.
        </Note>
      ) : null}
      {projections.length > withInjuries.length ? (
        <Note>
          {PROJECTION_LABEL} Projections with the injury term cover the next seven days. Projections are never scored or
          compared with the market.
        </Note>
      ) : null}
      {testing ? (
        <Note>
          These are v2m&apos;s numbers. It was still in testing on this day and has been the published model since {formatShortDay(V2M_PUBLISH_ET_DATE!)};
          each game page also has v2&apos;s, the one published then.
        </Note>
      ) : null}
      {beforeInjuries.length > 0 ? (
        <Note>
          {beforeInjuries.length === forecasts.length ? "These numbers" : "Some numbers on this day"} were sealed by{" "}
          {beforeInjuries[0].modelVersion}, which does not account for injuries.
        </Note>
      ) : null}
    </>
  );
}

/** One day's games: today's at /games, any other at /games/2026-11-08. */
export async function DayPage({ view: loaded }: { view: DayView }) {
  const { kind, etDate, todayEtDate: today, modelVersion } = loaded;
  const [liveState, games, counts, history, ledger] = await Promise.all([
    getLiveState(),
    getSeasonGames(),
    getGameCountsByDate(),
    getOddsHistory(),
    getSeasonLedger(),
  ]);
  const view: DayView = { ...loaded, games: knownSeals(loaded.games, liveState.generatedAt) };
  const nextDay = nearestGameDay(counts, etDate, 1);
  const [next, lastResults, flows] = await Promise.all([
    kind === "today" && nextDay ? loadDayView(nextDay) : null,
    kind === "today" ? loadLastResults(counts, today) : null,
    dayLines(view),
  ]);

  const teams = teamLines(liveState);
  // Past days show records through that date.
  const lines = kind === "past" ? recordsThrough(games, etDate) : teams;
  const lead = leadGame(view.games, kind);
  const tiles = view.games.map((game) => ({ game, tile: wallTile(game, { lines, modelVersion, kind }) }));
  const waiting = kind === "past" ? [] : view.games.filter((game) => game.status === "scheduled");
  const zone = waiting.length > 0 ? pacificZoneOfAll(waiting.map((game) => game.tipUtc)) : null;
  // A day before the record has no number to draw: the scores stand alone.
  const bare = tiles.every(({ tile }) => tile.draw === "empty");
  const key = {
    kinds: kindsInUse(tiles.map(({ tile }) => tile)),
    provisional: kind === "today",
    zone,
  };

  const sums = daySummary(view.games);
  const note = dayNote(view, view.games.length === 0 ? firstOf(games, nextDay) : null);
  const last = lastResults ? lastNight(lastResults.summary, lastResults.etDate, today) : null;
  // Before tonight's first final the last game day opens the page; after it, it is a footnote.
  const lastFirst = last !== null && sums.finals.length === 0 && !view.games.some((game) => game.status === "in-progress");
  const lastLine = (words: "short" | "full") =>
    last && lastResults ? (
      <>
        <SiteLink href={dayHref(lastResults.etDate, today)} className="gs-day-link">
          {last.day}
        </SiteLink>
        {last[words]}
      </>
    ) : null;

  const moved = kind === "future" ? null : dayMoves(history, games, kind === "past" ? etDate : null);
  const champion = kind === "future" ? null : oddsChartData(liveState.history, history).champion;
  const race = champion && kind === "past" ? through(champion, etDate) : champion;
  const record = recordBlock(versionLedger(ledger, modelVersion), liveState.record);
  const modelNote = view.games.some((game) => game.forecast?.absencePoints) && view.games.some((game) => game.forecast?.absencePoints === null);
  const rows = view.games.map((game) => detailRow(game, { lines, modelVersion, kind, modelNote }));
  const providers = [...new Set(view.games.flatMap((game) => (game.status === "final" && game.market ? [game.market.provider] : [])))];
  const definitions = dayDefinitions({
    line: view.games.some(hasLine),
    hill: tiles.some(({ tile }) => tile.draw === "hill") || (next !== null && next.games.length > 0),
    market: rows.some((row) => row.away.market !== null) ? providers.join(" or ") : null,
    out: rows.some((row) => row.away.out !== null),
    moved: moved !== null,
    lead: lead !== null,
  });

  const wall =
    view.games.length > 1 || lead === null ? (
      <section aria-labelledby="day-games" className="v-sec gs-wall-sec">
        <SectionHead
          id="day-games"
          title={gamesTitle(view.games.length)}
          note={bare ? undefined : "The more of a team's color, the better its chance"}
          right={<WallKey {...key} place="wide" />}
        />
        <Wall count={view.games.length} label={`Games on ${formatLongDay(etDate)}`} bare={bare}>
          {tiles.map(({ game, tile }) => (
            <li key={game.id}>
              <DayTile game={game} tile={tile} lines={flows} />
            </li>
          ))}
        </Wall>
        <WallKey {...key} place="narrow" />
        <WallNotes view={view} />
      </section>
    ) : (
      <WallNotes view={view} />
    );
  const details = (
    <GameByGame
      rows={rows}
      note={
        sums.decided > 0
          ? `Favorites won ${sums.favoritesWon} of ${sums.decided}, 548 expected ${sums.expected.toFixed(1)}${sums.even > 0 ? `, ${sums.even} even` : ""}`
          : null
      }
    />
  );
  const movedAndRace =
    moved && race && race.dates.length > 1 ? (
      <div className="v-duo v-sec">
        <MovedPanel moved={moved} today={today}>
          {last && !lastFirst ? <Note>{lastLine("full")}</Note> : null}
        </MovedPanel>
        <TitleRacePanel series={race} />
      </div>
    ) : null;
  const track = <RecordPanel block={record} missed={liveState.record.missed} />;
  const nextPanel = next && next.games.some((game) => game.status === "scheduled") ? next : null;

  return (
    <>
      <PageStamp generatedAt={liveState.generatedAt} />
      <DateStrip selected={etDate} today={today} games={view.games} />
      <main className="gs-page">
        <div className="pp-container">
          <PageTitle
            size="day"
            title={
              <>
                <span className="gs-date-long">{formatLongDay(etDate)}</span>
                <span className="gs-date-short">{dayTitleShort(etDate)}</span>
              </>
            }
            note={
              <>
                <b>{note.lead}</b> {note.rest} {lastFirst ? lastLine("short") : null}
                {kind === "today" ? null : (
                  <SiteLink href="/games" className="gs-day-link">
                    Back to today
                  </SiteLink>
                )}
              </>
            }
          />
          {view.scoresAvailable ? null : (
            <div className="gs-notice">
              <Notice live>{SCORES_NOTICE}</Notice>
            </div>
          )}
        </div>
        {lead ? (
          <DayLead
            game={lead}
            lines={lines}
            modelVersion={modelVersion}
            line={{ flow: flows.ready[lead.id] ?? null, pending: flows.pendingIds.has(lead.id) ? flows.pending : null }}
          />
        ) : null}
        <div className="pp-container">
          {view.games.length > 0 ? wall : null}
          {view.games.length === 0 && nextPanel ? (
            <div className="v-sec gs-next-first">
              <NextDayPanel view={nextPanel} lines={teams} whole />
            </div>
          ) : null}
          {kind === "today" ? null : view.games.length > 0 ? details : null}
          {movedAndRace}
          {kind === "today" && view.games.length > 0 ? (
            <>
              {nextPanel ? (
                <div className="v-duo v-sec">
                  <NextDayPanel view={nextPanel} lines={teams} />
                  {track}
                </div>
              ) : null}
              {details}
            </>
          ) : null}
          {kind === "today" && view.games.length > 0 && nextPanel ? (
            <HowToRead items={definitions} columns />
          ) : (
            <div className="v-duo v-sec">
              <HowToRead items={definitions} />
              {track}
            </div>
          )}
        </div>
      </main>
      {kind === "today" ? <AutoRefresh live={view.games.some((game) => game.status === "in-progress")} /> : null}
    </>
  );
}
