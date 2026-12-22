import type { Metadata } from "next";
import { Fragment } from "react";
import { SiteLink } from "@/components/layout/SiteLink";
import { TableScroll } from "@/components/layout/TableScroll";
import gameEvaluation from "../../../docs/live/evaluation-games.json";
import injuryEvaluation from "../../../docs/live/evaluation-injury.json";
import seasonEvaluation from "../../../docs/live/evaluation-season.json";
import scoreEvaluation from "../../../docs/score/evaluation.json";
import stage2Evaluation from "../../../docs/score/evaluation-stage2.json";
import {
  IN_GAME_SIGMA,
  INJURY_PARAMS,
  INJURY_STATUS_TABLE,
  INJURY_SURVIVAL,
  LIVE_MODEL_VERSION,
  LIVE_PARAMS,
  LIVE_SIMULATION_ITERATIONS,
  REFERENCE_MODEL_VERSION,
} from "@/lib/season/params";
import { BOX_STATS, type BoxStat } from "@/lib/score/box-model";
import {
  SCORE_BETA,
  SCORE_BOOK,
  SCORE_CHECKPOINT_DAYS,
  SCORE_MODEL_VERSION,
  SCORE_MODEL_VERSION_S2,
  SCORE_ON_COURT,
} from "@/lib/score/params";
import { IMPACT_LABEL, SCORE_LABEL } from "@/lib/season/player-stats";
import { V4_MODEL_VERSION } from "@/lib/season/params-v4";
import { V5_MODEL_VERSION } from "@/lib/season/params-v5";
import { V2M_MINUTES, V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_PUBLISH_ET_DATE } from "@/lib/season/params-v2m-publish";
import { CLASSIC } from "@/lib/elo/classic";
import { ELO_AVERAGE, ELO_PER_POINT } from "@/lib/elo/scale";
import { formatShortDay } from "@/lib/utils/dates";
import { POLICY_REVISIONS } from "@/lib/season/policy-revisions";
import { PROJECTION_WITH_INJURIES_LABEL } from "@/lib/season/projections";
import { PROJECTION_LABEL } from "@/lib/view/projection";
import { homeCourt, pairGap } from "@/lib/view/ratings";
import { getLiveState } from "@/lib/live-data/published";
import { ClassicEloCredit } from "@/components/live/ClassicEloCredit";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { ContentsBar } from "./ContentsBar";
import { OnThisPage } from "./OnThisPage";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "How 548 rates the 30 NBA teams and turns the ratings into forecasts: the injury adjustment from the NBA injury report, the season simulation, the two seals per game, the market reference and the validation results, including what failed.",
  alternates: { canonical: "/how-it-works" },
};

/** No claim about the model against the market before this many scored games. */
const MARKET_CLAIM_GAMES = 500;

const LEDGER_URL = "https://github.com/bilguutei2k/playoff-pulse/tree/live-data/data/live/ledger";
const REGISTRATION_URL =
  "https://github.com/bilguutei2k/playoff-pulse/blob/main/docs/live/registration.md";
const V4_REGISTRATION_URL = "https://github.com/bilguutei2k/playoff-pulse/blob/main/docs/live/registration-v4.md";
const V5_REGISTRATION_URL = "https://github.com/bilguutei2k/playoff-pulse/blob/main/docs/live/registration-v5.md";
const V2M_REGISTRATION_URL = "https://github.com/bilguutei2k/playoff-pulse/blob/main/docs/live/registration-v2m.md";
const SCORE_REGISTRATION_URL =
  "https://github.com/bilguutei2k/playoff-pulse/blob/main/docs/score/registration.md";
const SCORE_STAGE2_REGISTRATION_URL =
  "https://github.com/bilguutei2k/playoff-pulse/blob/main/docs/score/registration-stage2.md";

/** The 548 score's stats in plain words, in coefficient order. */
const SCORE_STAT_NAMES: Record<BoxStat, string> = {
  points: "Points",
  fieldGoalsAttempted: "Field-goal attempts",
  freeThrowsAttempted: "Free-throw attempts",
  threePointersMade: "Three-pointers made",
  assists: "Assists",
  turnovers: "Turnovers",
  offensiveRebounds: "Offensive rebounds",
  defensiveRebounds: "Defensive rebounds",
  steals: "Steals",
  blocks: "Blocks",
  fouls: "Fouls",
};

function fixed(value: number, digits = 3): string {
  return value.toFixed(digits);
}

function interval(lower: number, upper: number): string {
  return `${lower >= 0 ? "+" : ""}${lower.toFixed(4)} to ${upper >= 0 ? "+" : ""}${upper.toFixed(4)}`;
}

/** A signed difference with a true minus sign, e.g. "−0.0051". */
function difference(value: number, digits = 4): string {
  return `${value < 0 ? "−" : "+"}${Math.abs(value).toFixed(digits)}`;
}

function share(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

// In page order: the rating, the forecasts made from it, how they are checked and where they
// fall short, then the reference sections. Other pages link to these ids.
const SECTIONS = [
  { id: "ratings", title: "The 548 rating" },
  { id: "game-forecasts", title: "From rating to game forecast" },
  { id: "injuries", title: "Injuries" },
  { id: "season-odds", title: "Season, playoff and title odds" },
  { id: "in-game", title: "In-game estimates" },
  { id: "track-record", title: "Sealing and the track record" },
  { id: "testing", title: "How it tested" },
  { id: "shortfalls", title: "Where it fell short" },
  { id: "limits", title: "What it does not do" },
  { id: "known-issues", title: "Known issues" },
  { id: "market", title: "The market reference" },
  { id: "minutes", title: "Expected minutes: what changed" },
  { id: "policy-revisions", title: "Policy revisions" },
  { id: "roster-state", title: "In testing: roster-state models v4 and v5" },
  { id: "minutes-in-testing", title: "In testing: expected minutes" },
  { id: "score", title: "The 548 score" },
  { id: "glossary", title: "Glossary" },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

/** The revision v2 is at now: the table is frozen, so the last row is current. */
const CURRENT_REVISION = POLICY_REVISIONS[POLICY_REVISIONS.length - 1];

/** "2026-11-04 06:13:03 UTC" from an ISO instant. */
function utc(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;
}

function Section({ id, children }: { id: Exclude<SectionId, "known-issues">; children: React.ReactNode }) {
  const title = SECTIONS.find((section) => section.id === id)?.title ?? id;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="panel pt-4 sm:pt-5">
      <h2 id={`${id}-title`} className="headline text-21">
        {title}
      </h2>
      <div className="mt-4 grid max-w-[68ch] gap-4 text-[15.5px] leading-7 text-ink-2">{children}</div>
    </section>
  );
}

function Term({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-line py-3.5 first:pt-0 last:border-b-0 last:pb-0 sm:grid-cols-[11.5rem_minmax(0,1fr)] sm:gap-5">
      <dt className="font-semibold text-ink">{term}</dt>
      <dd className="text-ink-2">{children}</dd>
    </div>
  );
}

/**
 * A season on one line: Safari and Chrome would break it at its hyphen. Punctuation after it
 * goes inside, since Safari leaves a gap where a figure ends one text node.
 */
function Season({ children }: { children: string }) {
  return <span className="whitespace-nowrap">{children}</span>;
}

/** Model version strings stay in mono so they never read as words. */
function Version({ children }: { children: string }) {
  return <span className="num whitespace-nowrap text-[0.92em] text-ink">{children}</span>;
}

export default async function HowItWorksPage() {
  const liveState = await getLiveState();
  const { generatedAt, modelVersion } = liveState;
  const home = homeCourt(liveState);
  const gap = pairGap(liveState);
  // From V2M_PUBLISH_ET_DATE the published model is v2m (src/lib/season/params-v2m-publish.ts):
  // the minutes rule is the model's, described in "Expected minutes: what changed", and the
  // in-testing section goes. Before it, the page is as it was.
  const v2mPublished = modelVersion === V2M_MODEL_VERSION;
  const published = v2mPublished ? V2M_MODEL_VERSION : LIVE_MODEL_VERSION;
  const publishedSince = V2M_PUBLISH_ET_DATE ? formatShortDay(V2M_PUBLISH_ET_DATE) : null;
  const sections = SECTIONS.filter((section) => (v2mPublished ? section.id !== "minutes-in-testing" : section.id !== "minutes"));
  const gate = gameEvaluation.gameLevel.gateSeasons;
  const separate = gameEvaluation.gameLevel.reportedSeparately;
  const series = gameEvaluation.playoffs.seriesAgainstSrsHome;
  const checkpoints = seasonEvaluation.gateSeasons.byCheckpoint;
  const checkpointRows = [
    ["Dec 1", checkpoints.dec1],
    ["Feb 1", checkpoints.feb1],
    ["Apr 1", checkpoints.apr1],
  ] as const;
  const injury = injuryEvaluation.gates;
  const injuryReported = injuryEvaluation.reportedOnly;
  const injurySeasons = injuryReported.perSeason;
  const injuryCheckpoints = injury.T4.checks;
  const checkpointLabel: Record<string, string> = { dec1: "Dec 1", feb1: "Feb 1", apr1: "Apr 1" };
  const scoreRmse = scoreEvaluation.rmse;
  const scoreGames = scoreEvaluation.gameLevel;
  const ownerCheck = (group: string) => {
    const row = scoreEvaluation.ownerChecks.find((check) => check.group === group);
    return row ? Math.abs(row.scoreMapped).toFixed(1) : "n/a";
  };
  // Stage 2, the on-court part (docs/score/evaluation-stage2.json, a second use of the test seasons).
  const onCourt = stage2Evaluation;
  const onCourtCheck = (group: string) => {
    const row = onCourt.ownerChecks.find((check) => check.group === group);
    return row ? Math.abs(row.stage2Mapped).toFixed(1) : "n/a";
  };
  const worseSeasons = onCourt.forward.bySeason.filter((season) => season.ratio >= 1).map((season) => `${season.season - 1}-${String(season.season).slice(2)}`);

  return (
    <>
      <PageStamp generatedAt={generatedAt} />
    <main className="pp-container pb-4 pt-7 sm:pt-11">
      <div className="grid gap-10 lg:grid-cols-[13.5rem_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <OnThisPage sections={sections} />
        </aside>

        <div className="flex min-w-0 max-w-[50rem] flex-col gap-6">
          <header className="pb-2">
            <p className="text-15 text-ink-2">Methodology</p>
            <h1 className="headline mt-1 text-32 sm:text-46">How it works</h1>
            <p className="mt-4 max-w-[64ch] text-[17px] leading-7 text-ink">
              548 rates all 30 NBA teams in points per game, from every final score since <Season>2004-05,</Season> and
              updates the ratings as games finish. The difference between two teams&apos; ratings, with home court, rest
              and the players on the NBA injury report, gives a game&apos;s expected margin and each team&apos;s chance of
              winning. The same ratings run {LIVE_SIMULATION_ITERATIONS.toLocaleString("en-US")} simulations of the rest of
              the season for the playoff and title odds. Game forecasts sealed before tip are scored in a public record; a
              game that tips without a seal is counted as missed, and nothing is backfilled.
            </p>
            <p className="mt-4 max-w-[64ch] border-l-[3px] border-warn pl-3 text-[15px] leading-6 text-ink">
              <strong>Limits.</strong> 548{" "}
              <a href="#limits" className="pp-link">
                does not foresee
              </a>{" "}
              new injuries, minutes moving between teammates or matchups. Its game forecasts are{" "}
              <a href="#shortfalls" className="pp-link">
                mildly overconfident
              </a>
              , and no skill is claimed for its title odds. Three{" "}
              <a href="#known-issues" className="pp-link">
                known issues
              </a>{" "}
              in <Version>{published}</Version>&apos;s injury handling{v2mPublished ? ", kept unchanged from v2," : null} stay
              until the next model version: an absence still running when the regular season ends costs a team in every
              simulated playoff game, an absence inferred from box scores can outlast a player&apos;s time on the team or in
              the rotation, and the return table assumes that an absent player misses at least one more game.
            </p>
            <p className="mt-4 max-w-[64ch] text-[16px] leading-7 text-ink-2">
              This page says what the numbers on the{" "}
              <SiteLink href="/rankings" className="pp-link">
                rankings
              </SiteLink>
              ,{" "}
              <SiteLink href="/games" className="pp-link">
                games
              </SiteLink>
              ,{" "}
              <SiteLink href="/odds" className="pp-link">
                odds
              </SiteLink>{" "}
              and{" "}
              <SiteLink href="/record" className="pp-link">
                record
              </SiteLink>{" "}
              pages mean, how they were tested, and where they fall short. Every term is defined in the{" "}
              <a href="#glossary" className="pp-link">
                glossary
              </a>
              . The archived{" "}
              <SiteLink href="/retrospective" className="pp-link">
                2026 retrospective
              </SiteLink>{" "}
              is a separate project and stays as it was.
            </p>
            {v2mPublished ? (
              <p className="mt-4 text-[13px] leading-6 text-ink-3">
                Published model <Version>{V2M_MODEL_VERSION}</Version>
                {publishedSince ? ` since ${publishedSince}` : null}, with injuries and a new rule for expected minutes.{" "}
                <Version>{LIVE_MODEL_VERSION}</Version>, the model it replaced (policy revision {CURRENT_REVISION.revision}), and{" "}
                <Version>{REFERENCE_MODEL_VERSION}</Version>, without injuries, keep sealing beside it and keep their own
                records.
              </p>
            ) : (
              <p className="mt-4 text-[13px] leading-6 text-ink-3">
                Published model <Version>{LIVE_MODEL_VERSION}</Version>, policy revision {CURRENT_REVISION.revision}, with
                injuries.{" "}
                <Version>{REFERENCE_MODEL_VERSION}</Version>, without them, keeps sealing beside it and keeps its own
                record.
              </p>
            )}
            <nav id="hiw-sections" aria-label="On this page" className="mt-5 lg:hidden">
              <ul className="flex flex-wrap gap-2 text-[13px]">
                {sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`} className="pp-pill hover:border-ink hover:text-ink">
                      {section.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </header>
          {/* Phones and tablets: the same list, reachable from any depth once this one scrolls away. */}
          <ContentsBar sections={sections} listId="hiw-sections" />

          <Section id="ratings">
            <p>
              <strong className="text-ink">What it is.</strong> The model&apos;s estimate of how good a team is at full
              strength, in points per game better or worse than an average team. A Kalman filter keeps it up to date over
              every final score since <Season>2004-05:</Season> each result moves both teams&apos; ratings by how far the
              margin was from the one expected, and by more while a rating is less certain. Blowouts count only up to{" "}
              {LIVE_PARAMS.marginCap} points, and the margins are adjusted for{" "}
              <a href="#injuries" className="pp-link">
                who missed each game
              </a>
              , to approximate each team at full strength. A new season starts from the last one&apos;s ratings, shrunk
              toward average. The parameters were fitted on seasons 2005 to 2015 only, then frozen.
            </p>
            <p>
              <strong className="text-ink">The scale.</strong> The front page and the{" "}
              <SiteLink href="/rankings" className="pp-link">
                rankings
              </SiteLink>{" "}
              show it on the Elo scale: {ELO_AVERAGE} plus {ELO_PER_POINT} times the points per game. Nothing new is
              estimated. It is the same rating in other units, for display only: no forecast, seal or record changes with
              it.
            </p>
            <p>
              <strong className="text-ink">Why {ELO_PER_POINT}.</strong> An Elo scale is defined by a curve on which a
              gap of 400 points means ten-to-one odds. NBA final margins vary by about 13 points around the expected
              margin, and matching the curve to that gives about {ELO_PER_POINT} Elo points for one point per game. It
              is a unit conversion, chosen once and fixed.
              {home ? ` Home court, ${home.points.toFixed(1)} points now, is about ${home.elo} on this scale.` : null}
            </p>
            <p>
              <strong className="text-ink">What {ELO_AVERAGE} means.</strong> An average team at full strength: the 30
              ratings average {ELO_AVERAGE}. &ldquo;Now&rdquo; takes off the points the season odds count for each
              team&apos;s current absences, and nothing is added back, so its league average sits below {ELO_AVERAGE}{" "}
              whenever players are out.
            </p>
            <p>
              <strong className="text-ink">How sure it is.</strong> The likely range is one standard deviation either
              side of the rating: the model gives about two chances in three that a team&apos;s true strength lies
              inside it. It is measured against the league average, because part of the model&apos;s uncertainty is
              shared by every team and cancels when teams are compared.
              {gap === null ? null : ` Teams within about ${gap} points of each other are not reliably ordered.`}
            </p>
            <p>
              <strong className="text-ink">What it is not.</strong> It is not an Elo system: no Elo update rule
              produces the number, which is why it is called the 548 rating. Nor is the Elo-scale number an input: 548
              does not compute game odds from it. Those come from the{" "}
              <a href="#game-forecasts" className="pp-link">
                game forecast
              </a>
              , which uses the rating in points per game, its own estimate of how much final margins vary, home court,
              rest and the injury report.
            </p>
            <p>
              <strong className="text-ink">Past teams.</strong> The rankings page also rates{" "}
              <SiteLink href="/rankings#past-teams" className="pp-link">
                past teams
              </SiteLink>
              , worked out afterwards by the same method: one pass over every game since <Season>2004-05,</Season> read
              at the end of each regular season and again after the playoffs. {ELO_AVERAGE} is the average team of each
              season, so the numbers say how far a team stood above its own league, not who would win across years.
              Missing players are counted from <Season>2010-11</Season> on. The forecasts&apos; own pass starts counting
              them in <Season>2020-21,</Season> which would move these numbers by up to 16 points. 548 has no box scores
              for playoff games before <Season>2020-21,</Season> nor for Chicago&apos;s and New Orleans&apos;s games
              from <Season>2012-13</Season> to <Season>2017-18,</Season> so those count at their final score. No
              forecast uses any of this.
            </p>
            <p>
              <strong className="text-ink">Classic Elo.</strong> For comparison, the rankings page also shows a classic Elo
              rating: FiveThirtyEight&apos;s published NBA formula (a K factor of {CLASSIC.k}, a multiplier for the
              margin of victory, {CLASSIC.homeAdvantage} points of home court, and a quarter of the way back to{" "}
              {CLASSIC.carryMean} each new season), started from its <Season>2014-15</Season> ratings and continued by
              548 with every final score since. Our rebuild matches the last ratings FiveThirtyEight published, at the
              end of <Season>2022-23,</Season> within one point for every team. Classic Elo knows nothing about
              injuries, it is not sealed or scored on this site, and 548 makes no claim about which of these two
              ratings is more accurate. The Elo row under{" "}
              <a href="#testing" className="pp-link">
                How it tested
              </a>{" "}
              is a different one, with settings fitted to earlier seasons.
            </p>
            <p className="text-[14px] leading-6 text-ink-3">
              <ClassicEloCredit />
            </p>
          </Section>

          <Section id="game-forecasts">
            <p>
              <strong className="text-ink">The expected margin.</strong> The difference between the two ratings in points
              per game, plus home court, less the points the model takes off each side for players on the{" "}
              <a href="#injuries" className="pp-link">
                NBA injury report
              </a>
              . A team playing the second night of a back-to-back gives up {LIVE_PARAMS.b2b} points. Home court is one
              slowly moving number for the whole league, kept by the same filter as the ratings
              {home ? `: ${home.points.toFixed(1)} points now` : null}. In the playoffs the rating difference counts{" "}
              {LIVE_PARAMS.playoffSpread} times, and home court is worth {LIVE_PARAMS.hcaPlayoffDelta} points more.
            </p>
            <p>
              <strong className="text-ink">The chance.</strong> Rating uncertainty is added to the game&apos;s own
              randomness when the margin is turned into a chance of winning, so forecasts are pulled toward even when the
              model knows less.
            </p>
            <p>
              The{" "}
              <SiteLink href="/" className="pp-link">
                front page
              </SiteLink>{" "}
              works one coming game through, and each game&apos;s own page shows what its margin is made of. The injury
              points, and the adjustment of the ratings for who missed each game, came with{" "}
              <Version>{LIVE_MODEL_VERSION}</Version>; every rating parameter is unchanged from{" "}
              <Version>{REFERENCE_MODEL_VERSION}</Version>.
            </p>
          </Section>

          <Section id="injuries">
            <p>
              <strong className="text-ink">Player value.</strong> Each
              player&apos;s value comes from ESPN box scores: his Game Score per minute (a one-number
              summary of a box-score line), weighted toward recent games and pulled toward a
              replacement level of {INJURY_PARAMS.gRep} per minute until he has played about{" "}
              {INJURY_PARAMS.k.toLocaleString("en-US")} minutes, times the minutes he has been playing
              lately. A player at or below replacement level is worth nothing, so listing him changes
              nothing.
              {v2mPublished ? (
                <>
                  {" "}
                  How those minutes are counted changed on {publishedSince}:{" "}
                  <a href="#minutes" className="pp-link">
                    what changed
                  </a>
                  .
                </>
              ) : null}
            </p>
            <p>
              <strong className="text-ink">Status weights.</strong> Each
              listed player counts by how often players with his status did not play in <Season>2021-22</Season> to{" "}
              <Season>2023-24:</Season> Out {share(INJURY_STATUS_TABLE.O)}, Doubtful {share(INJURY_STATUS_TABLE.D)},
              Questionable {share(INJURY_STATUS_TABLE.Q)}, Probable and Available{" "}
              {share(INJURY_STATUS_TABLE.P)}. These rates count every game a listed player did not play, for any
              reason, so they measure how often he sat, not how often an injury kept him out. A team&apos;s expected
              absence is the sum, and every unit of Game Score costs {INJURY_PARAMS.beta} points of margin. Every seal
              since policy revision 2 stores each player behind those points; earlier seals kept at most three a side.
              The game page lists them all by status, and a game card names up to three listed out, doubtful or
              questionable, largest first, and says how many more.
            </p>
            <p>
              <strong className="text-ink">Full-strength ratings.</strong>{" "}
              From <Season>2020-21,</Season> when box scores begin, the ratings learn from margins adjusted for who
              actually missed each game. A team that won without its star gets more credit, so its
              rating is meant to describe it with everyone available, and a long absence is meant not to be
              counted twice. This only approximates full strength: absences are estimated from box scores, a game
              whose box score is not stored yet moves the ratings by its plain margin, and the model can be wrong.
              The front page, the rankings and the odds page show that rating beside a &ldquo;now&rdquo; rating with
              current absences.
            </p>
            <p>
              <strong className="text-ink">The final seal.</strong> Injury
              news often lands in the afternoon, so each game is sealed twice: in the morning, and by
              the first update in the hour before tip, both from results through the previous day, the final one
              with the latest report. A box score that arrives late can still change the ratings between the two.
              The final seal is scored. If the report cannot be read, a seal uses the last
              good one when it is under 24 hours old and says so; otherwise it has no absences and is
              marked as missing them. A team that the report in use marks &ldquo;NOT YET
              SUBMITTED&rdquo; (teams often file only in the evening) is not counted as healthy:
              its side of the seal counts the team&apos;s current absences, the players who missed its
              last game, exactly as the season odds charge its next game, and the seal records that it
              did. Seals written before this rule (policy revision 2, from November 3, 2026) counted nobody for such a
              team. A team that is
              simply not on the report has nobody listed.
            </p>
            <p>
              <strong className="text-ink">Return estimates.</strong> In
              the season odds, a player counted as out misses the number of further team games read
              from a return table fitted on <Season>2021-22</Season> to <Season>2023-24,</Season> then returns:
              about{" "}
              {INJURY_SURVIVAL.short[0].toFixed(1)} more games for a fresh short absence, and{" "}
              {INJURY_SURVIVAL.long[0].toFixed(1)} when the report&apos;s reason names a surgery, tear,
              fracture or similar. Return estimates come from that table only. It is a rough average, not a
              medical estimate, and two of the{" "}
              <a href="#known-issues" className="pp-link">
                known issues
              </a>{" "}
              are in how it is built and used. ESPN&apos;s estimated
              return dates are stored at every update for later study, but never used.
            </p>
            <p>
              <strong className="text-ink">Not expected back.</strong> Since policy revision 4, a player
              the site judges, from public news, will not play again this season is charged in the season odds for every
              remaining game, playoffs included, instead of the return table&apos;s estimate. The list is kept by
              hand in the site&apos;s code and changed only through a reviewed pull request; today it holds Kristaps
              Porziņģis, who stepped away from the Warriors on November 6. A listed player who appears in a box
              score again stops being treated this way on his own. Seals are unchanged: they count him by the
              report&apos;s status, as before.
            </p>
            <p>
              <strong className="text-ink">The test.</strong> The adjustment
              was fitted on <Season>2021-22</Season> to <Season>2023-24</Season> and registered, with its pass rule,
              before it was run on the test
              seasons; its results were committed after the registration. The base model&apos;s own numbers on
              those seasons already existed. It ran once on {injuryEvaluation.games.toLocaleString("en-US")}{" "}
              regular-season games in <Season>2024-25</Season> and <Season>2025-26,</Season> against{" "}
              <Version>{REFERENCE_MODEL_VERSION}</Version> on the
              same games.
            </p>
            <TableScroll label="Registered injury test" className="rounded-lg border border-line bg-panel">
              <table className="pp-table">
                <caption className="sr-only">Registered injury test, 2024-25 and 2025-26</caption>
                <thead>
                  <tr>
                    <th scope="col">Registered test</th>
                    <th scope="col" className="num">
                      With injuries
                    </th>
                    <th scope="col" className="num">
                      <Version>{REFERENCE_MODEL_VERSION}</Version>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Brier, both seasons</th>
                    <td className="num">{fixed(injuryReported.overall.injury.brier, 4)}</td>
                    <td className="num">{fixed(injuryReported.overall.plain.brier, 4)}</td>
                  </tr>
                  {injurySeasons.map((row) => (
                    <tr key={row.season}>
                      <th scope="row">
                        Brier, {row.season - 1}-{String(row.season).slice(2)}
                      </th>
                      <td className="num">{fixed(row.injury.brier, 4)}</td>
                      <td className="num">{fixed(row.plain.brier, 4)}</td>
                    </tr>
                  ))}
                  <tr>
                    <th scope="row">Log loss</th>
                    <td className="num">{fixed(injury.T2.injury, 4)}</td>
                    <td className="num">{fixed(injury.T2.plain, 4)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Calibration slope</th>
                    <td className="num">{fixed(injury.T3.injury)}</td>
                    <td className="num">{fixed(injury.T3.plain)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Favorite won</th>
                    <td className="num">{share(injuryReported.overall.injury.accuracy)}</td>
                    <td className="num">{share(injuryReported.overall.plain.accuracy)}</td>
                  </tr>
                </tbody>
              </table>
            </TableScroll>
            <p className="text-[14px] leading-6 text-ink-3">
              The Brier difference is {difference(injury.T1.difference)}, with a 95% interval of{" "}
              {difference(injury.T1.lower)} to {difference(injury.T1.upper)} from a bootstrap of{" "}
              {injury.T1.clusters} game dates, and it is below zero in each season, which is what the
              rule required. The slope stayed within the registered 0.02 of <Version>{REFERENCE_MODEL_VERSION}</Version>
              &apos;s. In the season simulator, playoff-odds Brier and win-total error stayed within
              their tolerances at every checkpoint (
              {injuryCheckpoints
                .map(
                  (row) =>
                    `${checkpointLabel[row.checkpoint]}: ${fixed(row.makePlayoffsBrier.injury, 4)} against ${fixed(row.makePlayoffsBrier.plain, 4)}`,
                )
                .join("; ")}
              ). Using the 3:00 AM Pacific report instead of the one an hour before tip, Brier was{" "}
              {fixed(injuryReported.morningPoint.injuryBrier, 4)} against{" "}
              {fixed(injuryReported.overall.injury.brier, 4)}.
            </p>
            <ul className="grid list-disc gap-2 pl-5">
              <li>
                <strong className="text-ink">Not an untouched holdout.</strong>{" "}
                Both test seasons, <Season>2024-25</Season> and <Season>2025-26,</Season> were among the 2023 to 2026
                seasons seen when{" "}
                <Version>{REFERENCE_MODEL_VERSION}</Version>&apos;s form was chosen, and this model keeps that form.
                That can move the comparison either way, so the test is not conservative. Two test seasons are thin,
                and the test covers the policy as registered (revision 0), judged on the seal an hour before tip; the
                sealed record is the real test.
              </li>
              <li>
                <strong className="text-ink">The market stayed ahead.</strong>{" "}
                On the {injuryReported.market.games.toLocaleString("en-US")} test games with a stored
                ESPN spread (its timing unknown), the market scored{" "}
                {fixed(injuryReported.market.marketBrier ?? 0, 4)} against{" "}
                {fixed(injuryReported.market.injuryBrier ?? 0, 4)} for this model and{" "}
                {fixed(injuryReported.market.plainBrier ?? 0, 4)} for <Version>{REFERENCE_MODEL_VERSION}</Version>. No
                claim is made against the market.
              </li>
              <li>
                <strong className="text-ink">What it does not do.</strong> It
                does not simulate injuries that have not happened, redistribute minutes, account for
                matchups, or use plus-minus. Report names it cannot match to a box score, such as a
                rookie who has not played, count as zero. Until a game&apos;s box score is stored, the ratings learn
                from its final margin without the absence adjustment.
              </li>
              <li>
                The live season odds read each player&apos;s current status from the latest report,
                which the test could only approximate from stored reports. The test used the same
                return table, never return dates.
              </li>
            </ul>
          </Section>

          <Section id="season-odds">
            <p>
              Each run simulates the rest of the season{" "}
              {LIVE_SIMULATION_ITERATIONS.toLocaleString("en-US")} times. Every simulated season
              draws team strengths from the rating uncertainty, so a team that is better than
              expected stays better through that season. The simulation then applies NBA
              tiebreakers, the play-in tournament and a best-of-seven bracket with home court by
              regular-season record.
            </p>
            <p>
              Players the model currently counts as out (listed Out or Doubtful on the latest
              report, or out of the team&apos;s last game and not listed as probable or available) cost their team
              points in each simulated game for as long as the return table expects them to miss, and then
              return. One exception is a{" "}
              <a href="#known-issues" className="pp-link">
                known issue
              </a>
              : a player still expected out when the regular season ends costs his team in every simulated
              playoff game. A player not expected back this season costs his team in every remaining game, and a
              player another team&apos;s report now lists no longer costs his old team (both since policy revision
              4). Injuries that have not happened yet are not simulated, and how much leaving them out
              changes the season and title odds has not been measured.{" "}
              <SiteLink href="/odds#absences-title" className="pp-link">
                Who is counted as out
              </SiteLink>
              .
            </p>
            <p>
              The tiebreak code reproduced all 100 real seeds across <Season>2021-22</Season> to{" "}
              <Season>2025-26.</Season> It leaves
              out the rules comparing records against playoff-eligible teams, which those seasons
              did not need. Games the league has not scheduled yet, such as NBA Cup knockout slots,
              are played against an average opponent on a neutral floor until the real game
              appears.
            </p>
            <p>
              Once the regular season ends, the pages switch on their own to the play-in and then
              the playoffs. Real results replace simulation as they happen: finished play-in games,
              the actual bracket and the current score of each series. Eliminated teams drop to
              zero, and each series shows the chance of the favorite winning it from its current
              score. This logic was replayed over the real <Season>2021-22</Season> to <Season>2025-26</Season>{" "}
              postseasons.
            </p>
          </Section>

          <Section id="in-game">
            <p>
              During a game, the Live number is an estimate from the current margin, the time left
              and the sealed expected margin, using a noise setting of {IN_GAME_SIGMA} points. Live
              scores reach only this estimate. They never change ratings or sealed forecasts.
            </p>
            <p>
              It passed checks at the end of the first, second and third quarters on <Season>2025-26</Season> games
              not used to fit it. Values between those points, and especially the final minutes, are
              interpolation and have not been validated. It ignores possession and fouls.
            </p>
          </Section>

          <Section id="track-record">
            <p>
              From 3:00 AM Pacific, once every earlier game is final, each game gets a morning seal. It uses
              only results through the previous day, so an afternoon result can never change an
              evening number. If an earlier game is still unresolved within six hours of tip, the
              forecast is sealed anyway and marked as sealed before that result was in. The first
              update in the hour before tip then writes a final seal, also from results through the
              previous day, with the latest NBA injury report. A morning seal made before any usable
              injury report had zero absences in it, so the first update with a usable report issues it
              again under its true time; the original stays in the ledger. The final seal is the one
              scored. A game that tips without one is scored on its reissued seal if it has one, else on
              its original morning seal, and is counted as &ldquo;no final seal&rdquo;, never as missed.
              The record also scores the original morning seals, the reissued seals and the latest
              seal before the final separately, each with its number of games. Since policy revision 2,
              every seal, morning, reissued or final, treats a team that has not filed yet the same way:
              it counts the players who missed the team&apos;s last game.
            </p>
            {v2mPublished ? (
              <p>
                <Version>{LIVE_MODEL_VERSION}</Version>, the model <Version>{V2M_MODEL_VERSION}</Version> replaced on{" "}
                {publishedSince}, keeps writing its morning, reissued and final seals for every game exactly as before,
                so its record, with its policy revisions, continues beside v2m&apos;s. v2m&apos;s own record starts at
                its first seal.
              </p>
            ) : null}
            <p>
              <Version>{REFERENCE_MODEL_VERSION}</Version>, the model {v2mPublished ? "v2" : "this one"} replaced, keeps writing its own morning
              seal for every game, so its record continues and stays on the{" "}
              <SiteLink href="/record" className="pp-link">
                record page
              </SiteLink>{" "}
              beside the current one. Each new seal also stores <Version>{REFERENCE_MODEL_VERSION}</Version>&apos;s
              number for the same game at the same moment, so the two are compared on identical
              games.
            </p>
            <p>
              Sealed forecasts are appended to a{" "}
              <a href={LEDGER_URL} className="pp-link">
                public ledger in Git
              </a>
              , and committed rows are never changed. A game that tips with no seal is recorded as
              missed and is never backfilled. If the scheduled job is running late, a game on
              today&apos;s slate shows a provisional number from the latest ratings; it is labeled
              as such, and it is never stored or scored. GitHub often starts scheduled jobs late, so
              season odds can take a few hours to reflect a final.
            </p>
            <p>
              The track record reports the Brier score (the average squared error of the forecasts;
              lower is better, and always saying 50% scores 0.250), the same score for always giving
              the home team the usual home win rate, and how often the favorite won. Missed seals,
              games with no final seal and seals made before a result was in are always shown. Until
              at least 500 games are scored, the record is labeled a small sample.
            </p>
          </Section>

          <Section id="testing">
            <p>
              The tables below are the original model&apos;s gates, before injuries; the injury
              test is under{" "}
              <a href="#injuries" className="pp-link">
                Injuries
              </a>
              . Gates were written down before any validation season was scored (
              <a href={REGISTRATION_URL} className="pp-link">
                registration
              </a>
              ). Every number below is walk-forward: each forecast uses only earlier games.
            </p>
            <TableScroll label="Game forecasts by model" className="rounded-lg border border-line bg-panel">
              <table className="pp-table">
                <caption className="sr-only">Regular-season game forecasts by model</caption>
                <thead>
                  <tr>
                    <th scope="col">Regular-season games</th>
                    <th scope="col" className="num">
                      2015-16 to 2021-22
                    </th>
                    <th scope="col" className="num">
                      2022-23 to 2025-26*
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">This model, Brier</th>
                    <td className="num">{fixed(gate.kalman.brier)}</td>
                    <td className="num">{fixed(separate.kalman.brier)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Elo with margin, Brier</th>
                    <td className="num">{fixed(gate.elo.brier)}</td>
                    <td className="num">{fixed(separate.elo.brier)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Season-to-date SRS, Brier</th>
                    <td className="num">{fixed(gate.srs.brier)}</td>
                    <td className="num">{fixed(separate.srs.brier)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Prior home-win rate, Brier</th>
                    <td className="num">{fixed(gate.homeRate.brier)}</td>
                    <td className="num">{fixed(separate.homeRate.brier)}</td>
                  </tr>
                  <tr>
                    <th scope="row">Favorite won (this model)</th>
                    <td className="num">{(gate.kalman.accuracy * 100).toFixed(1)}%</td>
                    <td className="num">{(separate.kalman.accuracy * 100).toFixed(1)}%</td>
                  </tr>
                </tbody>
              </table>
            </TableScroll>
            <p className="text-[14px] leading-6 text-ink-3">
              Lower Brier is better. Against Elo, the difference on the first window is{" "}
              {fixed(gate.againstElo.difference, 4)} (95% interval{" "}
              {interval(gate.againstElo.lower, gate.againstElo.upper)}, season-clustered). *An early
              test on these seasons influenced the choice of model type, so they are reported
              separately. Only forecasts sealed from <Season>2026-27</Season> on are fully untouched.
            </p>

            <TableScroll label="Season simulator checks" className="rounded-lg border border-line bg-panel">
              <table className="pp-table method-wrap-head">
                <caption className="sr-only">Season simulator checks by date</caption>
                <thead>
                  <tr>
                    <th scope="col">Season simulator</th>
                    <th scope="col" className="num">
                      Playoff odds, Brier
                    </th>
                    <th scope="col" className="num">
                      Win-% baseline, Brier
                    </th>
                    <th scope="col" className="num">
                      Win total error
                    </th>
                    <th scope="col" className="num">
                      Current-pace error
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {checkpointRows.map(([label, row]) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      <td className="num">{fixed(row.makePlayoffsBrier)}</td>
                      <td className="num">
                        {row.baselineBrier === null ? "n/a" : fixed(row.baselineBrier)}
                      </td>
                      <td className="num">{fixed(row.winTotalRmse, 2)}</td>
                      <td className="num">
                        {row.extrapolationRmse === null ? "n/a" : fixed(row.extrapolationRmse, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <p className="text-[14px] leading-6 text-ink-3">
              Seasons <Season>2015-16</Season> to <Season>2018-19</Season> and <Season>2021-22;</Season> the two
              irregular pandemic seasons are
              excluded. Win total error is the root-mean-square miss on final wins, in games;
              current-pace error is the same measure for simply extending each team&apos;s win rate
              so far over the full season. The win-% baseline predicts playoff spots from the
              current win percentage alone.
            </p>
          </Section>

          <Section id="shortfalls">
            <ul className="grid list-disc gap-3 pl-5">
              <li>
                <strong className="text-ink">
                  Game forecasts are mildly overconfident.
                </strong>{" "}
                The calibration slope was {fixed(gate.calibrationSlope, 2)} against a target range of
                0.90 to 1.10, so a stated 80% has been closer to 77%. The one permitted fix changed
                nothing, and any further correction would have been tuned on the test seasons, so it
                ships as is with this disclosure.
              </li>
              <li>
                <strong className="text-ink">
                  Midseason playoff odds are not claimed to be well calibrated.
                </strong>{" "}
                They failed the registered reliability check at opening night, Dec 1 and Feb 1, in
                small samples. On <Season>2022-23</Season> to <Season>2025-26</Season> they also did not beat a simple
                win-percentage
                read on Dec 1 and Feb 1.
              </li>
              <li>
                <strong className="text-ink">
                  No skill is claimed for title odds.
                </strong>{" "}
                A handful of champions cannot measure it.
              </li>
              <li>
                <strong className="text-ink">
                  No playoff advantage over a simpler reference is claimed.
                </strong>{" "}
                Series Brier was {fixed(series.gateSeasons.kalmanBrier)} against{" "}
                {fixed(series.gateSeasons.srsHomeBrier)} for the SRS + home reference on{" "}
                {series.gateSeasons.n} series from <Season>2015-16</Season> to <Season>2021-22,</Season> and that
                interval (
                {interval(series.gateSeasons.lower, series.gateSeasons.upper)}) crosses zero.
              </li>
              <li>
                <strong className="text-ink">
                  The market remained ahead in testing.
                </strong>{" "}
                On the test-season games with a stored ESPN spread, the market scored better than
                the model with injuries. No claim is made against the market.
              </li>
              <li>
                <strong className="text-ink">
                  Prospective results are the real test.
                </strong>{" "}
                Everything above is reconstructed after the fact. The sealed{" "}
                <SiteLink href="/record" className="pp-link">
                  track record
                </SiteLink>{" "}
                is the only forecast record made in advance, and it needs at least 500 games to mean
                much.
              </li>
            </ul>
          </Section>

          <Section id="limits">
            <ul className="grid list-disc gap-2 pl-5">
              <li>
                <strong className="text-ink">
                  It learns about injuries from the NBA injury report and from box scores.
                </strong>{" "}
                Listed players count by their status. A player who missed his team&apos;s last game and is not
                listed also counts in the season odds, and on a seal for a team that has not filed its report yet.
                It does not foresee injuries that have not
                happened, shift minutes to teammates, read matchups, or know about rest decisions
                that are not on the report.{" "}
                <a href="#injuries" className="pp-link">
                  How injuries work
                </a>
                .
              </li>
              <li>
                It cannot see off-season roster moves directly. Early in a season it leans on last
                season&apos;s results, shrunk toward average.
              </li>
              <li>It is not a betting product and makes no recommendations.</li>
              <li>
                Scores, schedules and market lines come from ESPN&apos;s public feeds, which are
                unofficial and undocumented. Injury statuses come from the NBA&apos;s public injury
                report PDFs, read without any arrangement with the league. There is no verified
                second source, and 548 is not affiliated with the NBA.
              </li>
            </ul>
          </Section>

          <aside id="known-issues" aria-labelledby="known-issues-title" className="notice">
            <h2 id="known-issues-title" className="text-[16px] font-bold">
              Known issues
            </h2>
            <p className="mt-1">
              Three confirmed defects in <Version>{LIVE_MODEL_VERSION}</Version>&apos;s injury handling, found by an
              independent review on <span className="whitespace-nowrap">2026-11-05.</span> They stay until the next
              model version, because fixing them changes
              the forecasts, and that needs a new version with its own record.
              {v2mPublished ? (
                <>
                  {" "}
                  <Version>{V2M_MODEL_VERSION}</Version>, published since {publishedSince}, changes only expected minutes,
                  so it keeps all three.
                </>
              ) : null}
            </p>
            <ul className="mt-2 grid list-disc gap-1 pl-5">
              <li>
                In the season simulation, a player still expected to be out when the regular season ends costs his team
                in every playoff game, instead of returning after the games he is expected to miss.
              </li>
              <li>
                A player inferred to be out from box scores, not from the report, can stay counted as out after he has
                left the team or the rotation. Since policy revision 4 the season odds stop counting him for his old
                team once another team&apos;s report lists him; until he plays for the new team, the ratings still
                credit his absence to the old one.
              </li>
              <li>
                The table of how many more games an absent player misses answers the wrong question: it assumes he
                misses at least one more game, so an inferred absence always costs the next game in full.
              </li>
            </ul>
          </aside>

          <Section id="market">
            <p>
              Each game shows the market&apos;s win probability beside the model&apos;s. It comes
              from the DraftKings line as published through ESPN&apos;s unofficial feed. Each
              side&apos;s line is converted to an implied probability, and the two are scaled to add
              up to 100%, which removes the bookmaker&apos;s margin (the vig). Before tip it is the
              latest line; once a game starts, it is the line captured when the forecast was sealed.
            </p>
            <p>
              The market number is for reference only. It is never a model input and is not part of the
              model&apos;s record. Once a version has {MARKET_CLAIM_GAMES} scored games, the{" "}
              <SiteLink href="/record" className="pp-link">
                record page
              </SiteLink>{" "}
              shows the market&apos;s Brier score beside the model&apos;s on the scored games with a stored line;
              until then no claim is made about the model against the market. This is not a betting product.
            </p>
          </Section>

          {v2mPublished ? (
            <Section id="minutes">
              <p className="font-medium text-ink">
                What changed{publishedSince ? ` on ${publishedSince}` : null}: the published model is now{" "}
                <Version>{V2M_MODEL_VERSION}</Version>, which is <Version>{LIVE_MODEL_VERSION}</Version> with one thing
                changed, how many minutes a player is expected to play. That is half of what his {IMPACT_LABEL} is made of,
                so {IMPACT_LABEL}, the injury lists, the game forecasts and the season odds all moved with it.
              </p>
              <p>
                <strong className="text-ink">The rule.</strong> A player&apos;s expected minutes are a weighted average of
                the minutes he has played, with three rules:
              </p>
              <ul className="grid list-disc gap-2 pl-5">
                <li>
                  <strong className="text-ink">Recent games count more.</strong> A game counts half as much after{" "}
                  {V2M_MINUTES.halfLife} more games (v2 used 3), so the last three games carry about a third of the
                  weight.
                </li>
                <li>
                  <strong className="text-ink">Blowouts count less.</strong> A game decided by {V2M_MINUTES.fullMargin}{" "}
                  points or fewer counts in full; beyond that it counts less and less, down to a fifth of a normal game at{" "}
                  {V2M_MINUTES.floorMargin} points or more, because starters sit late in lopsided games.
                </li>
                <li>
                  <strong className="text-ink">An injury exit is thrown out.</strong> A game in which he plays far less
                  than usual is held back. If he then misses his team&apos;s next game while listed on the NBA injury
                  report, the short game is never counted. If he plays the next game, or misses it without being listed,
                  it counts after all.
                </li>
              </ul>
              <p>
                How well he plays per minute is unchanged, and so is everything else in the model. Nothing in the rule was
                fitted to results: every number was fixed before it was tested.
              </p>
              <p>
                <strong className="text-ink">How it was checked.</strong> Before it was wired, v2m passed a registered
                check (in its{" "}
                <a href={V2M_REGISTRATION_URL} className="pp-link">
                  registration
                </a>
                ) on the <Season>2021-22</Season> to <Season>2023-24</Season> seasons: not worse than v2 on those
                seasons within margins fixed in
                advance. v2&apos;s half-life was fitted on those games and v2m has no fitted parameter. That check
                could only rule out a mistake; it does not show that v2m forecasts better.
              </p>
              <p>
                <strong className="text-ink">The record.</strong> v2m&apos;s record starts at its first seal and is
                labelled a small sample until 500 games are scored. v2 keeps sealing every game as before, and its record,
                with its policy revisions, stays on the{" "}
                <SiteLink href="/record" className="pp-link">
                  record page
                </SiteLink>{" "}
                beside v2m&apos;s and v1&apos;s. One registered reading against v2 is formed once, at 500 games; it is a
                guard against a mistake, not a test of an improvement.
              </p>
            </Section>
          ) : null}

          <Section id="policy-revisions">
            <p>
              <Version>{LIVE_MODEL_VERSION}</Version> keeps one version and one record. Changes to how it seals, or to
              how its season odds count absences, made after its registered test do not start a new version; each is
              a policy revision, in force from the
              moment its pull request was merged. A seal&apos;s revision is the one in force when it was issued: seals
              since November 6, 2026 store it, and older seals are labeled by their issue time, never rewritten.
              Revision 4 changes only the season odds, projections and injury lists: a seal issued under it is
              computed exactly as under revision 3.
            </p>
            <TableScroll label="Policy revisions" className="rounded-lg border border-line bg-panel">
              <table className="pp-table">
                <caption className="sr-only">Policy revisions of {LIVE_MODEL_VERSION}</caption>
                <thead>
                  <tr>
                    <th scope="col">Revision</th>
                    <th scope="col">In force from</th>
                    <th scope="col">What changed</th>
                  </tr>
                </thead>
                <tbody>
                  {POLICY_REVISIONS.map((row) => (
                    <tr key={row.revision}>
                      <th scope="row" className="num">
                        {row.revision}
                      </th>
                      <td className="whitespace-nowrap [font-variant-numeric:normal]">{utc(row.effectiveAt)}</td>
                      <td className="[font-variant-numeric:normal]">
                        {row.description} Pull request #{row.pullRequest}.
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <p>
              The registered test covers revision 0 only, and only its seal an hour before tip. It says nothing
              about the later morning, reissue and unfiled-team rules: the unfiled rule was checked against the
              test seasons after their results were known, so that check is exploratory, not a second test. The{" "}
              <SiteLink href="/record" className="pp-link">
                record page
              </SiteLink>{" "}
              splits the one record by revision for reference; the revisions cover different games and days, so
              that split is not a comparison of policies.
            </p>
          </Section>

          <Section id="roster-state">
            <p className="font-medium text-ink">
              Unproven, and not the published forecast: every forecast on this site is still{" "}
              <Version>{published}</Version>&apos;s.
            </p>
            <p>
              <strong className="text-ink">What it is.</strong> <Version>{V4_MODEL_VERSION}</Version> rates players
              rather than teams. One filter keeps a strength for every player, updated from box scores and game
              margins; a team&apos;s strength for a game is built from the players expected to play. The NBA injury
              report says who plays, and how long a listed player stays out is estimated from his diagnosis.
            </p>
            <p>
              <strong className="text-ink">How it was checked.</strong> Its first check (Stage A in the{" "}
              <a href={V4_REGISTRATION_URL} className="pp-link">
                registration
              </a>
              ) was a development check on seasons an earlier exploratory run had already seen, not an untouched
              test. It passed: on those development seasons it was not worse than v2. On the same games the market
              stayed ahead of both. That is all the check shows.
            </p>
            <p>
              Two parts did not earn their place in that check: integrating over players listed as Questionable or
              Doubtful, and a term for absences in the background. Both are kept as registered, because removing a
              part after seeing a result would need a new registration. They are candidates to simplify in a later
              version, to be tested there.
            </p>
            <p>
              <strong className="text-ink">Its record.</strong> v4 seals every game beside v2 and keeps its own
              record, starting at its first seal, on the{" "}
              <SiteLink href="/record" className="pp-link">
                record page
              </SiteLink>
              . Like every record here it is labeled a small sample until 500 games are scored.
            </p>
            <p>
              <strong className="text-ink">A second model in testing, v5.</strong>{" "}
              <Version>{V5_MODEL_VERSION}</Version> is v4 with one more reading of each player: in every game, how his
              team did with him on the floor against how it did with him off, taken as one more noisy reading of his
              strength. Its check (in its{" "}
              <a href={V5_REGISTRATION_URL} className="pp-link">
                registration
              </a>
              ) was a development check on seasons already studied, and it reproduced a result that had been seen
              before the model was registered. It passed. v5 seals beside v4 and keeps its own record on the record
              page; it changes no published number.
            </p>
          </Section>

          {v2mPublished ? null : (
          <Section id="minutes-in-testing">
            <p className="font-medium text-ink">
              In testing, and not the published forecast: this changes no published number. Every forecast, seal and
              548 impact on this site is still <Version>{LIVE_MODEL_VERSION}</Version>&apos;s.
            </p>
            <p>
              <strong className="text-ink">What it is.</strong> <Version>{V2M_MODEL_VERSION}</Version> is the published
              model with one thing changed: how many minutes a player is expected to play, which is half of what his
              548 impact is made of. Today the model gives his last three games as much weight as all his games before
              them, so one odd night can move the number a lot. v2m changes that in three ways.
            </p>
            <ul className="grid list-disc gap-2 pl-5">
              <li>
                <strong className="text-ink">A longer memory.</strong> A game counts half as much after{" "}
                {V2M_MINUTES.halfLife} more games instead of after 3, so the last three games carry about a third of the
                weight instead of half.
              </li>
              <li>
                <strong className="text-ink">Blowouts count less.</strong> A game decided by {V2M_MINUTES.fullMargin}{" "}
                points or fewer counts in full. Beyond that it counts less and less, down to a fifth of a normal game at{" "}
                {V2M_MINUTES.floorMargin} points or more, because starters sit late in lopsided games.
              </li>
              <li>
                <strong className="text-ink">An injury exit is thrown out.</strong> A game in which he plays far less than
                usual is held back. If he then misses his team&apos;s next game while listed on the NBA injury report, the
                short game is never counted: he left hurt, and it says nothing about his normal role. If he plays the next
                game, or misses it without being listed, the short game counts after all.
              </li>
            </ul>
            <p>
              <strong className="text-ink">Why.</strong> A player who left a game hurt after a few minutes, or sat the
              fourth quarter of a 40-point win, was being priced as if his role had shrunk. How well he plays per minute
              is unchanged. Nothing here was fitted to results: every number was fixed before v2m was tested.
            </p>
            <p>
              <strong className="text-ink">How it was checked.</strong> Before it was wired, v2m passed a registered check
              (in its{" "}
              <a href={V2M_REGISTRATION_URL} className="pp-link">
                registration
              </a>
              ) on the <Season>2021-22</Season> to <Season>2023-24</Season> seasons: its forecasts were not worse than
              the published model&apos;s within
              margins fixed in advance. That check could only rule out a mistake. It does not show that v2m forecasts
              better.
            </p>
            <p>
              <strong className="text-ink">Where it shows.</strong> v2m seals every game beside the published model and
              keeps its own record on the record page. Each player page shows one labelled line, &ldquo;In
              testing (v2m)&rdquo;, with v2m&apos;s expected minutes and impact for him, under the published 548 impact.
              Whether it becomes the published model is the owner&apos;s decision.
            </p>
          </Section>
          )}

          <Section id="score">
            <p className="font-medium text-ink">{SCORE_LABEL}</p>
            <p>
              <strong className="text-ink">What it is.</strong> The 548 score is a player rating on the{" "}
              <SiteLink href="/players" className="pp-link">
                players
              </SiteLink>{" "}
              and team pages, in points per 100 possessions: about how many more points his team scores than it
              allows, per 100 possessions with him on the floor, compared with an average player. 0 is average. It
              has two parts, and each player&apos;s page shows both: what his box score says, and what the results of
              the lineups he played in add or take away. The score is their sum.
            </p>
            <p>
              <strong className="text-ink">The box-score part.</strong> A player&apos;s box-score value starts from his
              team&apos;s net rating, opponent-adjusted and split evenly over the five on the floor, and moves up or
              down by how his box-score rates per 100 possessions differ from his teammates&apos;, using the weights
              below. His seasons are then combined: this season counts in full, each earlier season a quarter as much
              as the one after it, back three seasons, and every value is pulled toward a below-average{" "}
              {difference(SCORE_BOOK.replacement, 0)} with the weight of {SCORE_BOOK.pseudoPossessions} possessions, so
              the pull fades as he plays. The player page says how much of it comes from this season.
            </p>
            <TableScroll label="548 score weights" className="rounded-lg border border-line bg-panel">
              <table className="pp-table">
                <caption className="sr-only">The 548 score&apos;s box-score weights, the same for every position</caption>
                <thead>
                  <tr>
                    <th scope="col">Per 100 possessions on the floor</th>
                    <th scope="col" className="num">
                      Weight
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {BOX_STATS.map((stat) => (
                    <tr key={stat}>
                      <th scope="row">{SCORE_STAT_NAMES[stat]}</th>
                      <td className="num">{difference(SCORE_BETA[stat], 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <p className="text-[14px] leading-6 text-ink-3">
              The same weights apply to every position. They were fitted to how lineups actually scored, over{" "}
              <Season>2010-11</Season> to <Season>2019-20.</Season> A weight is the points per 100 possessions added for
              each extra one of that stat per
              100 possessions, above his teammates&apos; rate. Points and attempts work together: a made two-pointer
              adds points and an attempt, so missed shots cost.
            </p>
            <p>
              <strong className="text-ink">The on-court part.</strong> From each game&apos;s play-by-play, 548 works out
              who was on the floor for every stretch of the game, and how many points each side scored in it. It then
              asks how much better or worse each group of ten did than their box-score values predict, and shares that
              gap among the players, solving for everyone at once so that each share takes account of who he played
              with and against. Because the result of a single stretch is mostly luck, the answer is pulled
              hard toward each player&apos;s value from earlier seasons (a penalty worth{" "}
              {SCORE_ON_COURT.lambda.toLocaleString("en-US")} possessions), and it is carried from season to season, so
              it reflects several seasons of lineups and moves slowly. It is refreshed every {SCORE_CHECKPOINT_DAYS} days
              from the season&apos;s first game, with the games before that day; until this season&apos;s first refresh
              with stored lineups it is the value carried from <Season>2025-26.</Season> Games whose lineups cannot be
              rebuilt so that
              they match the box score and the final score are left out of it. It is small by design: among regular
              players in <Season>2020-21</Season> to <Season>2025-26</Season> its spread (standard deviation) was
              about{" "}
              {fixed(onCourt.deltaSize.sdDelta, 1)} points per 100 possessions, against {fixed(onCourt.deltaSize.sdBox, 1)}{" "}
              for the box-score part.
            </p>
            <p>
              <strong className="text-ink">How the box-score part was tested.</strong> The test was written down and
              frozen before any test season was read (
              <a href={SCORE_REGISTRATION_URL} className="pp-link">
                registration
              </a>
              ), and run once. Each team&apos;s net rating in a season was predicted from its players&apos; ratings at
              the end of the season before, weighted by the minutes they then played. Over{" "}
              {scoreEvaluation.teamSeasons} team-seasons from <Season>2020-21</Season> to <Season>2025-26,</Season> the
              box-score part&apos;s error was{" "}
              {fixed(scoreRmse.score, 2)} points per 100 possessions against {fixed(scoreRmse.comparatorUnfloored, 2)}{" "}
              for the old number, the Game Score rating behind 548 impact. It also beat team quality alone (
              {fixed(scoreRmse.teamNetOnly, 2)}) and last season&apos;s team rating ({fixed(scoreRmse.lastSeasonNet, 2)}).
              Predicting single games with the ratings held before each one, its average miss was{" "}
              {fixed(scoreGames.score.meanAbsoluteError, 2)} points against{" "}
              {fixed(scoreGames.comparatorUnfloored.meanAbsoluteError, 2)}. Most of the gain comes from adding team
              context, not from the new weights: Game Score&apos;s own weights inside the same team frame scored{" "}
              {fixed(scoreRmse.gameScoreFrame, 2)}. A version with different weights by position scored{" "}
              {fixed(scoreRmse.roleAware, 2)}; the score keeps one set of weights for everyone by choice.
            </p>
            <p>
              <strong className="text-ink">How the on-court part was tested.</strong> Its own test was also written down
              and frozen first (
              <a href={SCORE_STAGE2_REGISTRATION_URL} className="pp-link">
                registration
              </a>
              ), with every setting chosen on <Season>2010-11</Season> to <Season>2019-20,</Season> and run once. On the
              same {onCourt.teamSeasons}{" "}
              team-seasons, the full score&apos;s error was {fixed(onCourt.team.rmse.stage2, 2)} points per 100
              possessions against {fixed(onCourt.team.rmse.stage1, 2)} for the box-score part alone and{" "}
              {fixed(scoreRmse.comparatorUnfloored, 2)} for the old number. Predicting the margin of every stretch of
              play by five-man units in games the ratings had not seen ({onCourt.forward.stints.toLocaleString("en-US")}{" "}
              stretches), its error was {fixed(onCourt.forward.improvement * 100, 2)}% lower than the box-score
              part&apos;s; the gain is small because a stretch of play is mostly luck
              {worseSeasons.length > 0 ? ", and it was slightly worse in " : "."}
              {worseSeasons.map((season, index) => (
                <Fragment key={season}>
                  {index > 0 ? " and " : ""}
                  <Season>{index === worseSeasons.length - 1 ? `${season}.` : season}</Season>
                </Fragment>
              ))}{" "}
              Resampling whole seasons, the ratio of the two errors fell between{" "}
              {fixed(onCourt.bootstrap.teamBySeason.low, 3)} and {fixed(onCourt.bootstrap.teamBySeason.high, 3)} for
              teams and between {fixed(onCourt.bootstrap.forwardBySeason.low, 4)} and{" "}
              {fixed(onCourt.bootstrap.forwardBySeason.high, 4)} for the stretches, both below one. These seasons had
              already been used once, to test the box-score part, and their overall results were known when the
              on-court part was built, so this is supporting evidence, not confirmation. This
              season, <Season>2026-27,</Season> is the
              clean check.
            </p>
            <p>
              <strong className="text-ink">What it cannot see.</strong> Box scores record little defence beyond
              steals, blocks, rebounds and fouls. Against three-season adjusted plus-minus, which uses who was on the
              floor, the box-score part alone rates defence-first players about {ownerCheck("defenceFirstPlayers")}{" "}
              points per 100 too low, low-usage role players about {ownerCheck("lowUsageRolePlayers")} too low, and
              high-assist centres about {ownerCheck("highAssistCentres")} too low. With the on-court part added, the
              gaps were about {onCourtCheck("defenceFirstPlayers")}, {onCourtCheck("lowUsageRolePlayers")} and{" "}
              {onCourtCheck("highAssistCentres")}. That comparison flatters the on-court part, because it and adjusted
              plus-minus are built from the same lineup data. These gaps are rough: adjusted plus-minus is itself a
              noisy estimate, and the defence group is picked by it. Early in a season most of a score still comes from
              earlier seasons.
            </p>
            <p>
              <strong className="text-ink">What it is not.</strong> It is not a forecast input: no game, season or
              injury number uses it, and 548 impact on the{" "}
              <SiteLink href="/injuries" className="pp-link">
                injury pages
              </SiteLink>{" "}
              still comes from Game Score. The tests are about teams and five-man units, not players: they do not show
              that any one player&apos;s score or rank is right. The on-court part does not isolate defence or any
              single skill, does not fully remove the effect of teammates and opponents, and is slow by construction,
              so it is late to follow a real change in a player. It is not a reliable ranking of players.
            </p>
            <p className="text-[13px] leading-6 text-ink-3">
              Score model <Version>{SCORE_MODEL_VERSION_S2}</Version> (box-score part <Version>{SCORE_MODEL_VERSION}</Version>
              ). Experimental. If the on-court part cannot be computed on an update, the box-score part is shown alone
              under the box-score label.
            </p>
          </Section>

          <Section id="glossary">
            <span id="terms" className="block" aria-hidden />
            <dl>
              <Term term="548 rating">
                A team&apos;s strength in points per game better or worse than an average team, adjusted for who missed
                past games to approximate full strength. The front page, the{" "}
                <SiteLink href="/rankings" className="pp-link">
                  rankings
                </SiteLink>
                , the standings, the odds and the team pages print it on the{" "}
                <a href="#ratings" className="pp-link">
                  Elo scale
                </a>
                , where {ELO_AVERAGE} is average and {ELO_PER_POINT} points is one point per game; game pages keep it in
                points per game. The rank shown as #3 in the standings is the team&apos;s place among all 30 ratings.
              </Term>
              <Term term="Now">
                The 548 rating with the points the season odds count for a team&apos;s current absences taken off. Its next
                game can count other absences once its NBA injury report is filed; the team page shows that game&apos;s
                number.
              </Term>
              <Term term="548">
                Our chance of each team winning, from injury-adjusted team ratings, home court, rest and the players
                on the NBA injury report (for a team that has not filed yet, its current absences). A game&apos;s chances are shown as whole percents from 1% to 99%; season
                odds use &ldquo;&lt;1%&rdquo; and &ldquo;&gt;99%&rdquo; at the ends.
              </Term>
              <Term term="Expected margin">
                How many points the model expects the favorite to win by: the difference between the two ratings, plus
                home court and rest, less the points counted for absences. A card says it in words, such as &ldquo;548
                favors BOS by 4.5&rdquo;.
              </Term>
              <Term term="Sealed forecast">
                A pregame forecast fixed before tip, written to a public ledger and scored once the game ends.
                Only sealed forecasts count in the track record.
              </Term>
              <Term term="Morning seal">
                The first seal, from 3:00 AM Pacific, with the injury report available then.
              </Term>
              <Term term="Reissued morning seal">
                A morning seal issued again, once, because the first one was made before any usable injury
                report. It carries its real time, the original stays in the ledger, and it is scored if no final
                seal follows.
              </Term>
              <Term term="Not yet submitted">
                How the NBA injury report marks a team that has not filed for the day. Since policy revision 2, a seal
                counts such a team&apos;s current absences, the players who missed its last game, and the game page
                says so.
              </Term>
              <Term term="Final seal">
                The second seal, written by the first update in the hour before tip with the latest injury
                report. It is the number scored.
              </Term>
              <Term term="No final seal">
                A game that tipped without a final seal. Its reissued seal is scored if it has one, else its original
                morning seal, and the game is counted under this name in the track record. It is not a missed seal.
              </Term>
              <Term term="Policy revision">
                A labeled change to how {LIVE_MODEL_VERSION} seals, made after its registered test, within the same
                version and record. Each seal carries the revision in force when it was issued. See{" "}
                <a href="#policy-revisions" className="pp-link">
                  policy revisions
                </a>
                .
              </Term>
              <Term term="Missed seal">
                A game that tipped before any forecast was sealed. It is counted publicly and never backfilled.
              </Term>
              <Term term="Sealed before a result was in">
                Sealed on time while an earlier game was still unfinished, so that result is missing from its
                ratings. These seals are counted and still scored.
              </Term>
              <Term term="Before the record">
                A game that tipped before the first forecast was ever sealed. It was never part of the record.
              </Term>
              <Term term="Provisional number">
                A stand-in number for a game on today&apos;s slate, from the latest ratings and published absences,
                shown only when the scheduled update is late. It is labeled, replaced once the game is sealed, and
                never stored or scored.
              </Term>
              <Term term="Projection">
                A number for a game on a later day. Through the next seven days it is labeled &ldquo;
                {PROJECTION_WITH_INJURIES_LABEL}&rdquo; Its injury term follows the seal rules on a stored NBA
                report for that day when one exists, and otherwise counts current absences, as the season odds do;
                the label names which. Later games are labeled &ldquo;{PROJECTION_LABEL}&rdquo; and have no injury
                term. A projection is never stored, scored or compared with the market.
              </Term>
              <Term term="Injury list">
                A team&apos;s list for its next game on the{" "}
                <SiteLink href="/injuries" className="pp-link">
                  injury report page
                </SiteLink>
                : the NBA report&apos;s listings with their status and reason, and players the model infers from box
                scores (they missed recent games and are not listed), each with the points the model counts. It is
                the projection&apos;s own count for that game, never a seal.
              </Term>
              <Term term="548 impact">
                {IMPACT_LABEL} It is beta times the player&apos;s lost value in the replay&apos;s player book, from box
                scores through Game Score; the injury test checked team-level absence terms on game outcomes, never any
                single player&apos;s value, and minutes moving to teammates are not modeled. It is the number the
                forecast uses, and it is not the 548 score.
              </Term>
              <Term term="548 score">
                {SCORE_LABEL} Shown on player and team pages, signed: +3.0 is three points per 100 possessions better
                than an average player. A player&apos;s page splits it into its box-score part and its on-court part.
                It is never a forecast input. See{" "}
                <a href="#score" className="pp-link">
                  the 548 score
                </a>
                .
              </Term>
              <Term term="Live estimate">
                During a game, the model&apos;s in-game estimate from the score and the time left. The sealed
                pregame number stays beside it.
              </Term>
              <Term term="Market">
                The DraftKings line via ESPN, converted to a win probability with the vig removed. It is shown
                beside the model for reference only: never a model input and never advice. The record sets its Brier
                beside the model&apos;s only once a version has {MARKET_CLAIM_GAMES} scored games. See{" "}
                <a href="#market" className="pp-link">
                  the market reference
                </a>
                .
              </Term>
              <Term term="Play-in">
                The tournament for seeds 7 to 10 in each conference. The 7 and 8 seeds play for the 7th playoff
                spot; the loser then meets the winner of 9 against 10 for the 8th. A play-in chance is the chance
                of finishing 7th to 10th.
              </Term>
              <Term term="Brier score">
                The average squared gap between a forecast and the result, where the result is 1 if the team won
                and 0 if not. 0 is perfect, an even 50% call always scores 0.25, and lower is better.
              </Term>
              <Term term="Small sample">
                The label on every record below 500 scored games. Fewer games than that say little about the
                model&apos;s skill.
              </Term>
            </dl>
          </Section>
        </div>
      </div>
    </main>
    </>
  );
}
