import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ChanceArea } from "@/components/charts/ChanceArea";
import { SeedChart } from "@/components/charts/SmallBars";
import { AutoRefresh } from "@/components/live/AutoRefresh";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { AbsenceGap, NextGameInjuries, SeasonAbsences } from "@/components/teams/TeamAbsences";
import { GameLine } from "@/components/teams/GameLine";
import { SeasonGames } from "@/components/teams/SeasonGames";
import { TeamHead } from "@/components/teams/TeamHead";
import { TeamLine } from "@/components/teams/TeamLine";
import { TeamSchedule } from "@/components/teams/TeamSchedule";
import { TeamStats, type StatRow } from "@/components/teams/TeamStats";
import { WhoHasPlayed } from "@/components/teams/WhoHasPlayed";
import { Figure, Figures } from "@/components/ui/Figures";
import { Key } from "@/components/ui/Key";
import { Empty, Note } from "@/components/ui/Note";
import { SectionHead } from "@/components/ui/SectionHead";
import { TeamStrip } from "@/components/ui/TeamStrip";
import { TextLink } from "@/components/ui/TextLink";
import { ELO_AVERAGE, ELO_PER_POINT, eloRounded, toElo } from "@/lib/elo/scale";
import { loadDayView, todayEtDate } from "@/lib/live-data/day-loader";
import {
  getLiveState,
  getOddsHistory,
  getPlayerIndex,
  getProjections,
  getSeasonGames,
  getSeasonLedger,
  getTeamInjuryLists,
  getTeamPlayers,
} from "@/lib/live-data/published";
import { addDays } from "@/lib/season/dates";
import { SCORE_LABEL } from "@/lib/season/player-stats";
import { teamById } from "@/lib/season/teams";
import { formatLongDay, formatShortDay } from "@/lib/utils/dates";
import { formatChance } from "@/lib/utils/format";
import { injuriesHref } from "@/lib/view/filters";
import { blockFromList, totalPoints } from "@/lib/view/injury-report";
import { formatRating, oddsRows } from "@/lib/view/odds";
import { formatScore, teamRoster, type PlayerTableRow } from "@/lib/view/players";
import { formatElo } from "@/lib/view/rating-format";
import { ratingHistory, type RatingPoint } from "@/lib/view/rating-history";
import { teamSchedule } from "@/lib/view/team";
import { lineScale } from "@/lib/view/team-lines";
import { teamOddsHistory, type TeamOddsPoint } from "@/lib/view/team-odds-history";
import { absenceGap, nextGameAbsence } from "@/lib/view/team-page";
import {
  attendanceHead,
  forecastColor,
  gameLine,
  gamesAround,
  rosterMarks,
  scheduleMonths,
  seasonCounts,
  seasonPicture,
  teamSeries,
  withScoreboard,
} from "@/lib/view/team-season";
import { conferenceOrder, formatRecord, teamBySlug, teamColor, teamHref } from "@/lib/view/teams";

type Params = { params: Promise<{ abbr: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { abbr } = await params;
  const team = teamBySlug(abbr);
  if (!team) return { title: "Team not found" };
  return {
    title: `${team.name}: rating, schedule and odds`,
    description: `${team.name} 548 rating, record, playoff and title odds, and every game with its forecast.`,
    alternates: { canonical: teamHref(team.id) },
  };
}

/** The NBA report files the site stores begin with this ET date; before it nobody is "listed". */
const REPORTS_FROM = "2026-11-02";

export default async function TeamPage({ params }: Params) {
  const { abbr } = await params;
  const team = teamBySlug(abbr);
  if (!team) notFound();
  if (team.slug !== abbr) permanentRedirect(`/teams/${team.slug}`);

  const [liveState, games, ledger, history, projections, lists, players, index, oddsHistory] = await Promise.all([
    getLiveState(),
    getSeasonGames(),
    getSeasonLedger(),
    ratingHistory(),
    getProjections(),
    getTeamInjuryLists(),
    getTeamPlayers(team.id),
    getPlayerIndex(),
    getOddsHistory(),
  ]);
  const row = oddsRows(liveState, games).find((candidate) => candidate.teamId === team.id);
  if (!row) notFound();
  const { forecast, modelVersion } = liveState;
  const exact = forecast.phase !== "regular-season";
  const color = teamColor(team.id);
  const place = conferenceOrder(forecast.teams, team.conference).findIndex((t) => t.teamId === team.id) + 1;

  // The scoreboard is asked only on a day this team plays, for a game that is on.
  const stored = teamSchedule({ state: liveState, games, ledger, teamId: team.id, projections });
  const today = todayEtDate();
  const playsToday = stored.some(({ game, result }) => game.etDate === today && result === null && game.status !== "postponed");
  const { schedule, live } = withScoreboard(stored, playsToday ? (await loadDayView(today)).games : []);

  const season = seasonPicture(schedule);
  const near = gamesAround(schedule).map((game) => gameLine(game, team.id, modelVersion, live));
  const months = scheduleMonths(schedule);
  const oddsPoints = teamOddsHistory(oddsHistory, team.id, liveState.slateEtDate);
  const series = teamSeries(forecast.series, team.id);

  // Absences: the season simulation's, and the next game's own list.
  const modeled = liveState.injury !== null;
  const absences = liveState.absences.filter((absence) => absence.teamId === team.id).sort((a, b) => b.points - a.points);
  const list = lists?.teams.find((candidate) => candidate.teamId === team.id) ?? null;
  const block = list ? blockFromList(list) : null;
  const current = { points: liveState.absencePoints[team.id] ?? 0, absences };
  // The next game's count: its seal's once sealed (tonight's too, through the game), else its projection's.
  const next = stored.find((game) => game.game.status === "scheduled" || game.game.status === "in-progress") ?? null;
  const nextId = list?.nextGame?.gameId ?? next?.game.id ?? null;
  const nextRow = stored.find((game) => game.game.id === nextId) ?? null;
  const nextAbsence = nextGameAbsence(
    projections?.games.find((game) => game.gameId === nextId) ?? null,
    team.id,
    current,
    nextRow?.forecast?.source === "sealed" ? nextRow.forecast.absence : null,
  );
  const gap = modeled && list ? absenceGap(current, nextAbsence) : null;

  const roster = players ? teamRoster(players, index, lists) : [];
  const marks = players ? rosterMarks({ file: players, roster, list }) : [];
  const unlisted = marks.some((player) => player.marks.includes("unlisted"));
  const sum = (from: number, to: number) => row.seeds.slice(from, to).reduce((total, seed) => total + seed, 0);
  const chance = (value: number) => {
    const text = formatChance(value, { exact });
    return { value: text.replace("%", ""), unit: "%" as const };
  };
  const simulations = forecast.iterations.toLocaleString("en-US");

  return (
    <>
      <TeamStrip current={team.id} />
      <PageStamp generatedAt={liveState.generatedAt} />
      {live ? <AutoRefresh live /> : null}
      <main>
        <div className="pp-container">
          <TeamHead team={team} wins={row.wins} losses={row.losses} place={place} rating={formatElo(row.rating)} rank={row.ratingRank} />
          <div className="te-figures">
            <Figures columns={5}>
              <Figure {...chance(row.makePlayoffs)} label="Playoffs" />
              <Figure {...chance(row.playIn)} label="Play-in" />
              <Figure {...chance(row.topSix)} label="Top six" />
              <Figure {...chance(row.champion)} label="Title" />
              <Figure
                value={Math.round(row.projectedWins)}
                label={row.projectedWinsP10 === row.projectedWinsP90 ? "Wins" : `Wins, ${row.projectedWinsP10} to ${row.projectedWinsP90} likely`}
              />
            </Figures>
          </div>
        </div>

        {oddsPoints ? (
          <section className="te-chance" aria-labelledby="chance">
            <div className="pp-container">
              <SectionHead id="chance" title="Chance to make the playoffs" note="The more color, the better the chance" plain />
            </div>
            <ChanceArea
              teamId={team.id}
              what="Chance to make the playoffs"
              points={oddsPoints.map(({ date, makePlayoffs }) => ({ date, value: makePlayoffs }))}
            />
          </section>
        ) : null}

        <div className="pp-container">
          {season.counts.total > 0 ? (
            <section className="te-games" aria-labelledby="games">
              <SectionHead
                id="games"
                title={`${season.counts.total} games`}
                note={seasonCounts(season.counts)}
                right={
                  <Key
                    items={[
                      { mark: "sealed", label: "Won" },
                      { mark: "live", label: "Lost" },
                      { mark: { color: forecastColor(color) }, label: "Projected" },
                    ]}
                  />
                }
              />
              <SeasonGames picture={season} color={forecastColor(color)} />
            </section>
          ) : null}

          <div className="v-sec v-duo">
            <section aria-labelledby="finish">
              <SectionHead id="finish" title="Where they finish" note="Percent, by seed" />
              <div className="te-seeds">
                <SeedChart shares={row.seeds} color={color} />
              </div>
              <dl className="te-brackets">
                {[
                  { label: "Straight in", value: sum(0, 6) },
                  { label: "Play-in", value: sum(6, 10) },
                  { label: "Out", value: sum(10, row.seeds.length) },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{formatChance(value)}</dd>
                  </div>
                ))}
              </dl>
              <Note>
                {`Seeds in the ${team.conference}ern Conference (${teamById(team.id).division} Division), before the play-in puts two of its teams through.`}
              </Note>
            </section>
            <section aria-labelledby="near">
              <SectionHead id="near" title="Last and next" note="Dashed: projections, never scored" />
              {near.length > 0 ? (
                <div className="te-lines">
                  {near.map((line) => (
                    <GameLine key={line.gameId} line={line} />
                  ))}
                </div>
              ) : (
                <Empty title="No games are scheduled." />
              )}
              {series.length > 0 ? (
                <ul className="te-series">
                  {series.map((item) => (
                    <li key={item.id}>
                      <span>{item.text}</span>
                      <b>{item.result}</b>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          </div>

          <section className="v-sec" aria-labelledby="played">
            <SectionHead
              id="played"
              title="Who has played"
              right={
                marks.length > 0 ? (
                  <Key
                    items={[
                      { mark: "won", label: "Played" },
                      { label: <><i aria-hidden className="te-out-mark" />Did not</> },
                      ...(unlisted ? [{ label: <><i aria-hidden className="te-unlisted-mark" />Not listed</> }] : []),
                    ]}
                  />
                ) : undefined
              }
            />
            {players && marks.length > 0 ? (
              <WhoHasPlayed rows={marks} games={attendanceHead(players.games, schedule)} />
            ) : (
              <Empty title={players ? `No ${team.shortName} box score is stored yet.` : "Player stats are not published yet."} />
            )}
            <Note>
              {marks.length > 0
                ? "Points lost, the minus at the right: what the model takes off the next game's margin for that status. Its own estimate, not validated player by player. "
                : null}
              {unlisted && players
                ? `A dot: neither ESPN's box score nor the NBA report has him for that game, as before a trade${players.games[0]?.etDate < REPORTS_FROM ? `, and reports from before ${formatShortDay(REPORTS_FROM)} are not stored` : ""}. `
                : null}
              {`Projected games show 548's expected margin: with injuries for the coming week, from ratings alone after it, never scored. Likely wins: the range in which 8 of 10 of its ${simulations} simulations end. Midseason odds are not claimed to be well calibrated, and no skill is claimed for title odds.`}
            </Note>
          </section>

          <div className="v-sec v-duo te-duo">
            <section aria-labelledby="injuries">
              <SectionHead
                id="injuries"
                title="Injuries for the next game"
                right={<TextLink href={injuriesHref(team.id)}>Injury report</TextLink>}
              />
              {block ? (
                <>
                  <p className="te-lead">
                    <b>{block.gameLabel}</b> <span className="v-gray">{block.sourceLabel}</span>
                  </p>
                  {block.rows.length > 0 ? <NextGameInjuries block={block} /> : <Empty title="Nobody is listed." />}
                  <Note>
                    {block.note ? `${block.note} ` : null}
                    {`The model takes ${totalPoints(block.absencePoints).replace("−", "")} off the ${team.shortName} for this game. A projection, never a seal: a game's seals count the report in use when they are made.`}
                  </Note>
                </>
              ) : (
                <Empty title={lists ? `The ${team.shortName} have no game scheduled, so there is no injury list.` : "Injury lists are not published yet."} />
              )}
            </section>
            <section aria-labelledby="out">
              <SectionHead id="out" title="Out in the season odds" note={modeled ? `${totalPoints(absences.length > 0 ? current.points : 0)} in all` : undefined} />
              {!modeled ? (
                <Empty title="Injuries are not in this forecast yet.">{`It comes from ${modelVersion}, which does not account for the NBA injury report.`}</Empty>
              ) : absences.length > 0 ? (
                <SeasonAbsences rows={absences} />
              ) : (
                <Empty title={`The model counts no ${team.shortName} player as out right now.`} />
              )}
              {modeled ? (
                <Note>
                  {gap ? (
                    <>
                      <AbsenceGap parts={gap} notListed={list?.filing === "not-listed"} teamName={team.shortName} />{" "}
                    </>
                  ) : null}
                  Listed out or doubtful on the NBA report, or missed the last game and not listed. Expected games come
                  from a return table fitted on past seasons, never from reported return dates. A game&apos;s seal counts
                  the report in use at its seal instead, or these absences if the team has not filed yet.
                </Note>
              ) : null}
            </section>
          </div>

          <div className="v-sec v-half te-half">
            <section aria-labelledby="rating">
              <SectionHead id="rating" title="Rating over time" right={<TextLink href="/rankings">Every rating</TextLink>} />
              <dl className="te-pair">
                <div>
                  <dt>Full strength</dt>
                  <dd>{formatElo(row.rating)}</dd>
                  <dd>{`${formatRating(row.rating)} points a game`}</dd>
                </div>
                {modeled && row.ratingNow !== null ? (
                  <div>
                    <dt>Next game</dt>
                    <dd>{formatElo(nextAbsence.fromProjection ? row.rating - nextAbsence.points : row.ratingNow)}</dd>
                    <dd>{countedText(nextAbsence)}</dd>
                  </div>
                ) : null}
              </dl>
              {history.length > 0 ? (
                <RatingLines history={history} teamId={team.id} name={team.shortName} color={color} published={row.rating} modeled={modeled} />
              ) : (
                <Empty title="The rating history could not be rebuilt this time." />
              )}
              <Note>
                {`${ELO_AVERAGE} is an average team, and ${ELO_PER_POINT} points on this scale are one point a game. The line is rebuilt from results with the rating model alone, without the injury adjustment; the grounds are the league's full range and its middle half.${modeled ? " The open dot is today's published rating, which adjusts past margins for who played to approximate full strength. Next game takes off the absences counted for it." : ""}`}
              </Note>
            </section>
            <section aria-labelledby="odds-days">
              <SectionHead id="odds-days" title="Title and wins over time" right={<TextLink href="/odds">Every team&apos;s odds</TextLink>} />
              {oddsPoints ? (
                <OddsLines
                  points={oddsPoints}
                  color={color}
                  record={formatRecord(Math.round(row.projectedWins), Math.round(row.projectedLosses))}
                  exact={exact}
                />
              ) : (
                <Empty title={`Projected record: ${formatRecord(Math.round(row.projectedWins), Math.round(row.projectedLosses))}.`}>
                  The odds by day appear here from their second published day.
                </Empty>
              )}
              {oddsPoints ? (
                <Note>
                  {`Each day's published odds, as the forecast stood that day, from ${formatShortDay(oddsPoints[0].date)}. Not claimed to be well calibrated in midseason, and no skill is claimed for title odds.`}
                </Note>
              ) : null}
            </section>
          </div>

          <section className="v-sec" aria-labelledby="stats">
            <SectionHead id="stats" title="Season figures" right={<TextLink href="/players">Every player</TextLink>} />
            {roster.length > 0 && players ? (
              <>
                <TeamStats rows={roster.map(statRow)} caption={`${team.name}: averages, shooting and 548 score this season.`} />
                <Note>
                  {`Per game played for the ${team.shortName}, from ${players.games.length} stored ${players.games.length === 1 ? "box score" : "box scores"}, the latest on ${formatLongDay(players.games.at(-1)!.etDate)}. A traded player counts only his games here; his 548 score covers all his teams. ${index?.scoreLabel ?? SCORE_LABEL}`}
                </Note>
              </>
            ) : (
              <Empty title={players ? `No ${team.shortName} box score is stored yet.` : "Player stats are not published yet."} />
            )}
          </section>

          <section className="v-sec" aria-labelledby="schedule">
            <SectionHead
              id="schedule"
              title="Every game"
              right={
                <Key
                  items={[
                    { mark: "sealed", label: "Sealed before tip" },
                    { mark: "projected", label: "Projected, never scored" },
                  ]}
                />
              }
            />
            <TeamSchedule months={months} teamId={team.id} modelVersion={modelVersion} live={live} />
            <Note>
              {`548's number is for the favorite. ${liveState.ledgerStartedAt ? `The record starts ${formatShortDay(liveState.ledgerStartedAt.slice(0, 10))}; games before it have no forecast. ` : ""}A missed game is one that tipped without a seal; one without a final seal counts on its morning seal, and one with incomplete inputs was sealed before an earlier result was in. Games marked v1 or v2 were sealed by an earlier published model, and v1 does not account for injuries. Games more than a week away are projected from ratings alone, before injuries.`}
            </Note>
          </section>
        </div>
      </main>
    </>
  );
}

/** "7 players counted, from the NBA report, as sealed". */
function countedText(next: ReturnType<typeof nextGameAbsence>): string {
  const who = next.count === null ? "Absences counted" : next.count > 0 ? `${next.count} ${next.count === 1 ? "player" : "players"} counted` : "Nobody counted";
  return `${who}, from ${next.basis === "report" ? "the NBA report" : "current absences"}${next.source === "seal" ? ", as sealed" : ""}`;
}

function statRow(player: PlayerTableRow): StatRow {
  const { perGame, shooting } = player;
  const share = (value: number | null) => (value === null ? null : value * 100);
  return {
    id: player.athleteId,
    name: player.name,
    figures: [
      player.games,
      player.starts,
      perGame?.minutes ?? null,
      perGame?.points ?? null,
      perGame?.rebounds ?? null,
      perGame?.assists ?? null,
      perGame?.steals ?? null,
      perGame?.blocks ?? null,
      perGame?.turnovers ?? null,
      share(shooting.fieldGoal),
      share(shooting.threePoint),
      share(shooting.freeThrow),
    ],
    score: formatScore(player.score),
  };
}

function RatingLines({
  history,
  teamId,
  name,
  color,
  published,
  modeled,
}: {
  history: readonly RatingPoint[];
  teamId: string;
  name: string;
  color: string;
  published: number;
  modeled: boolean;
}) {
  const days = history.map((point) => {
    const sorted = Object.values(point.ratings).sort((a, b) => a - b);
    const at = (share: number) => toElo(sorted[Math.round(share * (sorted.length - 1))]);
    return {
      // The season's start has the first game's date; it belongs to the day before.
      date: point.preseason ? addDays(point.date, -1) : point.date,
      preseason: point.preseason,
      points: point.ratings[teamId],
      low: at(0),
      quarter: at(0.25),
      threeQuarters: at(0.75),
      high: at(1),
    };
  });
  const scale = lineScale([...days.flatMap((day) => [day.low, day.high]), toElo(published)], [50, 100, 200], { most: 5 });
  const latest = days[days.length - 1];
  const showPublished = modeled && Math.abs(published - latest.points) >= 0.05;
  return (
    <>
      <p className="te-legend">
        <span>
          <i aria-hidden className="te-legend-line" style={{ background: color }} />
          {`Rebuilt after ${formatShortDay(latest.date)}: ${formatElo(latest.points)}`}
        </span>
        {showPublished ? (
          <span>
            <i aria-hidden className="te-legend-dot" />
            {`Published today: ${formatElo(published)}`}
          </span>
        ) : null}
      </p>
      <TeamLine
        label={`${name} rating by game day`}
        dates={days.map((day) => day.date)}
        values={days.map((day) => toElo(day.points))}
        texts={days.map(
          (day) =>
            `${day.preseason ? "Season start" : `After ${formatShortDay(day.date)}`}, ${eloRounded(day.points)} (${formatRating(day.points)}), league ${Math.round(day.low)} to ${Math.round(day.high)}`,
        )}
        color={color}
        scale={scale}
        tick={String}
        bands={[
          { low: days.map((day) => day.low), high: days.map((day) => day.high), ink: 0.05 },
          { low: days.map((day) => day.quarter), high: days.map((day) => day.threeQuarters), ink: 0.08 },
        ]}
        mark={showPublished ? toElo(published) : undefined}
        tall
      />
    </>
  );
}

function OddsLines({ points, color, record, exact }: { points: readonly TeamOddsPoint[]; color: string; record: string; exact: boolean }) {
  const dates = points.map((point) => point.date);
  const latest = points[points.length - 1];
  const title = points.map((point) => point.champion);
  const wins = points.map((point) => point.projectedWins);
  const day = (point: TeamOddsPoint) => (point.today ? "Today" : formatShortDay(point.date));
  return (
    <>
      <p className="te-now">
        Chance to win the title <b>{formatChance(latest.champion, { exact })}</b>
      </p>
      <TeamLine
        label="Chance to win the title by day"
        dates={dates}
        values={title}
        texts={points.map((point) => `${day(point)}, ${formatChance(point.champion, { exact })} to win the title`)}
        color={color}
        scale={lineScale(title, [0.01, 0.02, 0.05, 0.1, 0.2, 0.25, 0.5], { most: 3, least: [0, 0.02], floor: 0, ceiling: 1 })}
        tick={(value) => `${Math.round(value * 100)}%`}
      />
      <p className="te-now">
        Projected wins <b>{latest.projectedWins.toFixed(1)}</b>, a <b>{record}</b> record
      </p>
      <TeamLine
        label="Projected wins by day"
        dates={dates}
        values={wins}
        texts={points.map((point) => `${day(point)}, ${point.projectedWins.toFixed(1)} projected wins`)}
        color={color}
        scale={lineScale(wins, [1, 2, 5, 10, 20], { most: 3, floor: 0 })}
        tick={String}
      />
    </>
  );
}
