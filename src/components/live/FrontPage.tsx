// The front page's sections: the thirty teams as a skyline and as a table, today's games, the
// week's moves, the title race, and one coming game worked through from its two ratings to its
// chance. The page (src/app/page.tsx) loads the data; numbers come from lib/view/ratings.ts and
// front-page.ts, geometry from charts/skyline.ts and front-sum.ts, words from front-copy.ts,
// styles from styles/v-front.css. All of it is printed on the server; FrontSkyline.tsx and the
// title race's own pointer are the only client code. Sorting and comparing is /rankings' job.

import type { CSSProperties } from "react";
import { Bell } from "@/components/charts/Bell";
import { MoveBar } from "@/components/charts/SmallBars";
import { TitleRibbon } from "@/components/charts/TitleRibbon";
import { SiteLink } from "@/components/layout/SiteLink";
import { FrontSkyline } from "@/components/live/FrontSkyline";
import { TeamLink } from "@/components/live/TeamLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { Key } from "@/components/ui/Key";
import { Notice } from "@/components/ui/Note";
import { SectionHead } from "@/components/ui/SectionHead";
import { SmallMatchup } from "@/components/ui/SmallMatchup";
import { TextLink } from "@/components/ui/TextLink";
import { eloRounded } from "@/lib/elo/scale";
import { inkOn } from "@/lib/season/team-colors";
import { bracketView, type BracketSide, type BracketView } from "@/lib/view/bracket";
import { splitPercents } from "@/lib/view/card";
import { byText } from "@/lib/view/charts/hill";
import { spotStyle } from "@/lib/view/charts/place";
import { skyline, type Skyline } from "@/lib/view/charts/skyline";
import { chartPair, type ChartPair } from "@/lib/view/charts/team";
import type { DayGame, DayView } from "@/lib/view/day";
import {
  SKYLINE_KEY,
  SKYLINE_NOTE,
  allGames,
  cardFoot,
  cardSentence,
  columnNumbers,
  frontNote,
  gamesNote,
  movesNote,
  nextDayNote,
  nextDayTitle,
  noGamesNote,
  noMovesNote,
  recordLine,
  skylineFloor,
  skylineLabel,
  skylineTitle,
  stopped,
  tableCaption,
  titleNote,
  type ExampleCopy,
} from "@/lib/view/front-copy";
import { biggestMoves, daySettled, modelChangeWithin, nextDayRows, ratingMoveScale, tileKey, type ForecastExample } from "@/lib/view/front-page";
import { sumChart, type SumChart } from "@/lib/view/front-sum";
import { SCORES_NOTICE } from "@/lib/view/how-to-read";
import type { ChartSeries } from "@/lib/view/odds-chart";
import { formatEloChange } from "@/lib/view/rating-format";
import type { RatingsRow, RatingsView } from "@/lib/view/ratings";
import { dayHref, gameHref, teamHref } from "@/lib/view/routes";
import { formatRecord, ordinal, ratingRanks, teamColor, teamDisplay, type TeamLine } from "@/lib/view/teams";

/* ---- Thirty teams ---- */

/** A mark for the skyline's key: the solid part or the outlined part of a column, in ink. */
const skylineKey = [
  { mark: "sealed", label: SKYLINE_KEY.now },
  { mark: "live", label: SKYLINE_KEY.full },
] as const;

/** The columns and the lines behind them. A column is `data-i`, its place from the left. */
function Columns({ rows, city, modeled }: { rows: readonly RatingsRow[]; city: Skyline; modeled: boolean }) {
  return (
    <div className="fr-base">
      <div className="fr-lines" aria-hidden>
        {city.lines.map(({ value, at, average }) => (
          <i key={value} data-average={average ? "" : undefined} style={{ bottom: `${at}%` }}>
            <em>{value}</em>
          </i>
        ))}
        {city.nameAverage ? (
          <span className="fr-average" style={{ bottom: `${city.lines.find(({ average }) => average)?.at}%` }}>
            Average
          </span>
        ) : null}
      </div>
      <div className="fr-cols" role="img" aria-label={skylineLabel({ teams: rows.length, floor: city.floor, modeled })}>
        {city.columns.map(({ teamId, solid, outline, top }, i) => {
          const color = teamColor(teamId);
          return (
            <span
              key={teamId}
              className="fr-col"
              data-i={i}
              data-out={outline === null ? undefined : ""}
              style={{ "--n": `${solid}%`, "--f": `${top}%`, "--k": color, "--on": inkOn(color) } as CSSProperties}
            >
              <b>{rows[i].elo}</b>
              {outline === null ? null : <i className="fr-out" />}
              <i className="fr-now">{rows[i].eloNow === null ? null : <em>{rows[i].eloNow}</em>}</i>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Every team by its rating at full strength: the picture's numbers, and the way to each team. */
function TeamRows({ rows, from, of, ranks, modeled }: { rows: readonly RatingsRow[]; from: number; of: number; ranks: Record<string, number>; modeled: boolean }) {
  return (
    <table className="fr-table">
      <caption className="sr-only">{tableCaption(from + 1, from + rows.length, of)}</caption>
      <colgroup>
        <col className="fr-c-place" />
        <col />
        <col className="fr-c-record" />
        <col className="fr-c-week" />
        {modeled ? <col className="fr-c-now" /> : null}
        <col className="fr-c-rating" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Place</span>
          </th>
          <th scope="col">Team</th>
          <th scope="col">Record</th>
          <th scope="col">7 days</th>
          {modeled ? (
            <th scope="col" className="fr-h-now">
              Now
            </th>
          ) : null}
          <th scope="col">Rating</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={row.teamId} data-i={from + i}>
            <td className="v-gray">{ranks[row.teamId]}</td>
            <th scope="row">
              <TeamLink teamId={row.teamId} strong logo={28} className="fr-team" />
            </th>
            <td className="v-gray">{formatRecord(row.wins, row.losses)}</td>
            <td className={row.change7 ? undefined : "v-gray"}>{row.change7 === null ? "–" : formatEloChange(row.change7)}</td>
            {modeled ? <td className="fr-h-now">{row.eloNow ?? "–"}</td> : null}
            <td className="fr-rating">{row.elo}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** All the teams, best first at full strength: a column each, then a row each. */
export function FrontRatings({ view, generatedAt }: { view: RatingsView; generatedAt: string }) {
  const { rows, modeled } = view;
  const city = skyline(rows);
  const ranks = ratingRanks(rows.map(({ teamId, points }) => ({ teamId, rating: points })));
  const half = Math.ceil(rows.length / 2);
  const last = rows.at(-1);
  return (
    <section aria-labelledby="thirty-teams" className="fr-teams" style={{ "--teams": rows.length } as CSSProperties}>
      <div className="pp-container">
        <SectionHead id="thirty-teams" title={skylineTitle(rows.length)} note={SKYLINE_NOTE} right={modeled ? <Key items={skylineKey} /> : undefined} />
      </div>
      <FrontSkyline
        teams={rows.map(({ teamId, elo, eloNow }, i) => ({
          teamId,
          name: teamDisplay(teamId).shortName,
          place: ranks[teamId],
          elo,
          eloNow,
          said: columnNumbers(elo, eloNow),
          top: city.columns[i].top,
        }))}
        plot={<Columns rows={rows} city={city} modeled={modeled} />}
        strip={
          <>
            <div className="fr-strip" aria-hidden>
              {rows.map(({ teamId, name }, i) => (
                <SiteLink key={teamId} href={teamHref(teamId)} tabIndex={-1} title={name} data-i={i}>
                  <TeamLogo teamId={teamId} size={28} chip={false} />
                  <span>{teamDisplay(teamId).code}</span>
                </SiteLink>
              ))}
            </div>
            <div className="fr-ends" aria-hidden>
              <span>1st</span>
              <span>{skylineFloor(city.floor)}</span>
              <span>{last ? ordinal(ranks[last.teamId]) : null}</span>
            </div>
          </>
        }
      >
        <div className="pp-container fr-rows">
          <div className="v-half fr-halves">
            <TeamRows rows={rows.slice(0, half)} from={0} of={rows.length} ranks={ranks} modeled={modeled} />
            {rows.length > half ? <TeamRows rows={rows.slice(half)} from={half} of={rows.length} ranks={ranks} modeled={modeled} /> : null}
          </div>
        </div>
      </FrontSkyline>
      <div className="pp-container fr-under">
        <p className="v-small v-gray">{frontNote(view, generatedAt)}</p>
        <div>
          <TextLink href="/rankings">Sort and compare</TextLink>
          <p className="v-small v-gray">Past teams, Classic Elo and the Top 20</p>
        </div>
      </div>
    </section>
  );
}

/* ---- Today's games ---- */

type Card = { game: DayGame; view: BracketView };

function side({ teamId, score, record, dim }: BracketSide, game: DayGame) {
  return { teamId, score, record: score === null ? record : null, lost: dim && game.status === "final" };
}

/** A game in the wall: the two teams, 548's number, and how the game stands. One link. */
function GameCell({ game, view }: Card) {
  const { tile } = view;
  const { lead, strong, tail } = cardFoot(game, view);
  const shown = tile.kind === "none" || stopped(game) ? null : tile;
  const none = tile.kind === "none" && !stopped(game) ? tile.text : "";
  return (
    <SiteLink href={gameHref(game.id)} className="v-cell fr-game" data-stopped={stopped(game) ? "" : undefined} aria-label={cardSentence(game, view)}>
      <SmallMatchup
        kind={shown === null ? "sealed" : shown.kind === "dash" ? "projected" : shown.kind}
        away={side(view.away, game)}
        home={side(view.home, game)}
        {...(shown ? { code: shown.code, percent: shown.percent } : { none })}
      />
      <span className="v-mm-foot">
        <span className={strong ? "font-bold" : "v-gray"}>{lead}</span>
        <span className="v-gray">{tail}</span>
      </span>
    </SiteLink>
  );
}

function Wall({ cards, label }: { cards: readonly Card[]; label: string }) {
  return (
    <ul className="fr-wall" aria-label={label}>
      {cards.map((card) => (
        <li key={card.game.id}>
          <GameCell {...card} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Today's games in tip order, and the next game day's once today has nothing live or left to
 * tip. The ratings stay first on the page at every hour. No rating is printed on a card: the
 * odds are not computed from the number the page shows.
 */
export function FrontGames({ view, next, lines, scored }: { view: DayView; next: DayView | null; lines: Record<string, TeamLine>; scored: number }) {
  const { games } = view;
  const card = (day: DayView) => (game: DayGame): Card => ({ game, view: bracketView({ game, lines, modelVersion: day.modelVersion }) });
  const today = games.map(card(view));
  const later = next && daySettled(games) ? nextDayRows(games, next.games).map(card(next)) : [];
  const all = next && later.length > 0 ? <TextLink href={dayHref(next.etDate, view.todayEtDate)}>{allGames(next.games.length)}</TextLink> : null;
  const key = tileKey([...today, ...later].filter(({ game }) => !stopped(game)));
  return (
    <section aria-labelledby="todays-games" className="v-sec pp-container">
      <SectionHead
        id="todays-games"
        title={today.length > 0 ? "Today's games" : "No games today"}
        note={today.length > 0 ? gamesNote(games) : noGamesNote(later.length > 0 && next ? next.etDate : null)}
        right={today.length === 0 && all ? all : <TextLink href="/games">All games</TextLink>}
      />
      {view.scoresAvailable ? null : (
        <div className="fr-notice">
          <Notice live>{SCORES_NOTICE}</Notice>
        </div>
      )}
      {today.length > 0 ? <Wall cards={today} label="Today's games" /> : null}
      {next && later.length > 0 ? (
        <>
          {today.length > 0 ? (
            <div className="fr-next">
              <h3>{nextDayTitle(next.etDate)}</h3>
              <span className="v-gray">{nextDayNote(next.games.length, next.etDate)}</span>
              {all}
            </div>
          ) : null}
          <Wall cards={later} label={`Games on ${nextDayTitle(next.etDate)}`} />
        </>
      ) : null}
      <div className="fr-foot">
        {key.length > 0 ? <Key items={key} /> : null}
        <p className="v-small v-gray">
          {recordLine(scored)} <TextLink href="/record">Record</TextLink>
        </p>
      </div>
    </section>
  );
}

/* ---- Moved this week, and the title race ---- */

/** The largest changes in the full-strength rating over the last seven days, risers first. */
export function RatingMoves({ view, until }: { view: RatingsView; /** The published state's date, which the change runs to. */ until: string }) {
  const moves = biggestMoves(view.rows);
  const scale = ratingMoveScale(moves);
  const since = view.change7Since;
  return (
    <section aria-labelledby="moved-this-week">
      <SectionHead id="moved-this-week" title="Moved this week" note="548 rating, last 7 days" />
      {moves.length === 0 || since === null ? (
        <p>{noMovesNote(since)}</p>
      ) : (
        <>
          <ul className="fr-moves">
            {moves.map(({ teamId, elo, change }) => (
              <li key={teamId}>
                <SiteLink
                  href={teamHref(teamId)}
                  className="v-go fr-move"
                  aria-label={`${teamDisplay(teamId).name}: ${elo - change} a week ago, ${elo} now at full strength, ${formatEloChange(change)}`}
                >
                  <TeamLink teamId={teamId} strong logo={28} link={false} />
                  <span className="v-small v-gray v-num fr-was">{`was ${elo - change}`}</span>
                  <span className="fr-track">
                    <MoveBar change={change / 100} scale={scale} color={teamColor(teamId)} />
                  </span>
                  <span className="v-fig">{elo}</span>
                </SiteLink>
              </li>
            ))}
          </ul>
          <p className="v-note fr-note">{movesNote(since, modelChangeWithin(since, until))}</p>
        </>
      )}
    </section>
  );
}

/** Who wins the title, day by day. */
export function FrontTitleRace({ series, simulations }: { series: ChartSeries; simulations: number }) {
  return (
    <section aria-labelledby="title-race">
      <SectionHead id="title-race" title="Title race" right={<TextLink href="/odds">All odds</TextLink>} />
      <TitleRibbon series={series} />
      <p className="v-note fr-note">{titleNote(simulations)}</p>
    </section>
  );
}

/* ---- From two ratings to a chance ---- */

const bandClass = (band: number, all: readonly number[]) => {
  const below = all[all.indexOf(band) + 1];
  return [band ? `fr-from-${band}` : "", below ? `fr-below-${below}` : ""].filter(Boolean).join(" ");
};

/** The parts, their sum and the hill, in one column of rows: words, then a plot on one scale. */
function SumDrawing({ chart, pair, copy }: { chart: SumChart; pair: ChartPair; copy: ExampleCopy }) {
  const all = chart.sides.map(({ band }) => band);
  return (
    <div className="fr-sum" aria-hidden>
      {copy.steps.map(({ key, label, detail }, i) => {
        const { bar, from, values } = chart.rows[i];
        return (
          <div key={key} className="fr-sum-row">
            <span className="fr-sum-name">
              <b>{label}</b> {detail ? <small>{detail}</small> : null}
            </span>
            <span className="fr-sum-plot">
              <i className="fr-even" />
              {from === null ? null : <i className="fr-joint" style={{ left: `${from}%` }} />}
              <i className="fr-bar" style={{ left: `${bar.left}%`, width: `${bar.width}%`, background: bar.color }} />
              {values.map(({ band, text, spot }) => (
                <span key={band} className={`fr-word ${bandClass(band, all)}`} style={spotStyle(spot)}>
                  {text}
                </span>
              ))}
            </span>
          </div>
        );
      })}
      <div className="fr-sum-row fr-sum-total">
        <span className="fr-sum-name">
          <b>Expected margin</b> <small>in points a game</small>
        </span>
        <span className="fr-sum-plot">
          <i className="fr-even" />
          <i className="fr-joint" style={{ left: `${chart.total.at}%` }} />
          <span className="fr-word" style={{ ...spotStyle(chart.total.spot), width: chart.total.spot.width }}>
            {chart.total.text}
          </span>
        </span>
      </div>
      <div className="fr-sum-row fr-sum-chance">
        <span className="fr-sum-name">
          <b>Chance</b> <small>each side of even is one team&apos;s share</small>
        </span>
        <span className="fr-sum-plot">
          <span className="fr-hill">
            <Bell pair={pair} transform={chart.transform} />
          </span>
          {chart.sides.map(({ band, words }) => (
            <span key={band} className={bandClass(band, all)}>
              {words.map(({ side, percent, size, small, text, spot, ink, over }) => (
                <span
                  key={side}
                  className="fr-word"
                  style={{ ...spotStyle(spot), color: ink, fontSize: small, bottom: over === null ? 9 : `calc(${Math.round(over * 100)}% + 6px)` }}
                >
                  <b style={{ fontSize: size }}>{percent}%</b>
                  {text}
                </span>
              ))}
            </span>
          ))}
        </span>
      </div>
      <div className="fr-sum-axis">
        <div>
          {chart.ticks.map(({ at, text }) => (
            <span key={at} style={{ left: `${at}%` }}>
              {text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** One coming game: its two ratings, what else counts, the margin they add up to, and the chance. */
export function RatingToForecast({ example: { game, fall }, copy, points, spread }: { example: ForecastExample; copy: ExampleCopy; points: Record<string, number>; spread: number }) {
  const source = game.forecast ?? game.projection;
  if (!source) return null;
  const pair = chartPair(game.awayId, game.homeId);
  const percents = splitPercents(source.homeWinProbability);
  const toHome = fall.teamId === game.homeId ? 1 : -1;
  const parts = copy.steps.flatMap(({ key }) => fall.rows.filter((row) => row.key === key).map(({ value }) => ({ key, points: value * toHome })));
  const margin = fall.total * toHome;
  const chart = sumChart({ pair, parts, margin, spread, percents });
  const elo = (teamId: string) => eloRounded(points[teamId]);
  const kind = game.forecast?.source === "sealed" ? "sealed" : "projected";
  const favorite = fall.teamId === game.homeId ? "home" : "away";
  return (
    <section aria-labelledby="ratings-to-chance" className="v-sec pp-container fr-example">
      <SectionHead id="ratings-to-chance" title="From two ratings to a chance" note="One coming game, worked through" right={<TextLink href="/how-it-works">How it works</TextLink>} />
      <div className="v-duo">
        <div>
          <ul className="sr-only">
            {copy.steps.map(({ key, label, detail }, i) => (
              <li key={key}>{`${label}${detail ? ` (${detail})` : ""}: ${byText(parts[i].points, pair)}${Math.abs(parts[i].points) < 0.05 ? "" : " points"}.`}</li>
            ))}
            <li>{`Expected margin: ${byText(margin, pair)}.`}</li>
            <li>{`Chance: ${pair.away.name} ${percents.away}%, ${pair.home.name} ${percents.home}%.`}</li>
          </ul>
          <SumDrawing chart={chart} pair={pair} copy={copy} />
        </div>
        <div className="fr-aside">
          <h3>
            <TextLink href={gameHref(game.id)}>{copy.matchup}</TextLink>
          </h3>
          <p className="v-gray">{copy.status}</p>
          <SmallMatchup
            size="big"
            kind={kind}
            code={pair[favorite].code}
            percent={percents[favorite]}
            away={{ teamId: game.awayId, score: elo(game.awayId) }}
            home={{ teamId: game.homeId, score: elo(game.homeId) }}
          />
          <p className="v-gray">{copy.units}</p>
        </div>
      </div>
    </section>
  );
}
