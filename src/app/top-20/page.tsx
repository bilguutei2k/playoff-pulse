import type { Metadata } from "next";
import { Fragment } from "react";
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { TeamLink } from "@/components/live/TeamLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { Figure, Figures } from "@/components/ui/Figures";
import { OpenRow } from "@/components/ui/OpenRow";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { PILLAR_KEYS, PILLAR_NAMES, type PageData, type VariantView } from "@/lib/rankings/page-data";
import { IMPACT_LABEL, SCORE_LABEL } from "@/lib/season/player-stats";
import { teamColor } from "@/lib/view/teams";
import pageJson from "../../../data/rankings/2026-12/page.json";
import { PILLAR_SHADES, fixed, ordinal } from "./format";
import { Headshot, PlayerCard, SCORE_NOTE_ID } from "./PlayerCard";

// The 548 Top 20, December 2026 edition (criteria v2): an editorial ranking from a published formula. The
// edition is frozen; everything shown comes from data/rankings/2026-12/page.json, written by
// scripts/rankings/build-page-data.ts. No live data: the page passes a null stamp.

const data = pageJson as unknown as PageData;

export const metadata: Metadata = {
  title: "The 548 Top 20",
  description:
    "An editorial ranking of the 20 players you would most want for a playoff series this season, from a published formula: every weight and each player's arithmetic shown. December 2026.",
  alternates: { canonical: "/top-20" },
};

const PILLAR_LINES: Record<(typeof PILLAR_KEYS)[number], string> = {
  impact: "How much better his teams are with him: box-score, plus-minus and hybrid metrics, a third each.",
  production: "Position-neutral scoring and playmaking: points times shooting efficiency, assists against turnovers.",
  winning: "Team success credited by his share, series won in the last three playoffs, and how his play held up in them.",
  eyeTest: "Judgment from people who watch: awards voting and six preseason top-100 lists.",
};

function Prose({ paragraphs, columns = false }: { paragraphs: string[]; columns?: boolean }) {
  return (
    <div className={columns ? "rk-prose rk-columns" : "rk-prose"}>
      {paragraphs.map((text, index) => (
        <p key={index}>{text}</p>
      ))}
    </div>
  );
}

/** The 548 score's labels, in full: once above card 1 and again in the method. */
function ScoreLabels() {
  const endLabel = data.cards.find((card) => card.score548.end2025_26)?.score548.end2025_26?.label;
  return (
    <>
      <p>{SCORE_LABEL}</p>
      <p>{IMPACT_LABEL}</p>
      {endLabel ? <p>{endLabel.charAt(0).toUpperCase() + endLabel.slice(1)}.</p> : null}
      <p>Here the 548 score is one input among several (in Impact&apos;s box-score and plus-minus families), not the ranking.</p>
    </>
  );
}

/** The top three, each linking to his card. */
function TopThree() {
  return (
    <ol className="rk-three" aria-label="The top three">
      {data.cards.slice(0, 3).map((card) => (
        <li key={card.athleteId}>
          <a href={`#rank-${card.rank}`}>
            <span className="rk-three-photo" style={{ borderColor: teamColor(card.teamId) }}>
              <Headshot src={card.headshot} name="" initials={card.initials} width={208} eager />
            </span>
            <span className="rk-three-figures">
              <b>{card.rank}</b>
              <span>{card.score.toFixed(1)}</span>
            </span>
            <span className="rk-three-name">{card.name}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

/** The 20 in two columns, each row leading to its card below. */
function Glance() {
  return (
    <ol className="rk-glance">
      {data.cards.map((card) => (
        <li key={card.athleteId}>
          <a href={`#rank-${card.rank}`} className="v-go">
            <span className="v-gray">{card.rank}</span>
            <TeamLogo teamId={card.teamId} size={26} />
            <span className="rk-glance-name">
              <b>{card.name}</b> <span className="rk-code">{card.team}</span>
            </span>
            <b className="v-fig">{card.score.toFixed(1)}</b>
          </a>
        </li>
      ))}
    </ol>
  );
}

function JustMissed() {
  return (
    <ol className="rk-missed">
      {data.justMissed.map((row) => (
        <li key={row.athleteId}>
          <b className="rk-rank">{row.rank}</b>
          <Headshot src={row.headshot} name={row.name} initials={row.initials} width={96} />
          <div>
            <p className="rk-missed-name">
              <SiteLink href={`/players/${row.athleteId}`}>{row.name}</SiteLink>
              <TeamLink teamId={row.teamId} form="code" logo={18} />
              <b className="v-fig">{row.score.toFixed(1)}</b>
              {!row.inPool ? (
                <span className="v-gray">
                  <sup aria-hidden>†</sup>
                  <span className="sr-only">(outside the reference pool, see the note below)</span>
                </span>
              ) : null}
            </p>
            <p className="rk-missed-parts">{PILLAR_KEYS.map((key) => `${PILLAR_NAMES[key]} ${fixed(row.pillars[key], 2)}`).join(" · ")}</p>
            {row.note ? <p>{row.note}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function CompareTable() {
  const outside = data.compare.some((row) => row.score548Rank === null);
  return (
    <div>
      <table className="v-table v-table-sticky rk-tight rk-wrap rk-compare">
        <caption className="sr-only">
          For the top 30 and the players named under &ldquo;Not on the list&rdquo;: our rank, the media consensus place and the 548 score&apos;s place in the pool.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="v-left">
              Player
            </th>
            <th scope="col">Our rank</th>
            <th scope="col">Media consensus</th>
            <th scope="col">548 score in the pool</th>
          </tr>
        </thead>
        <tbody>
          {data.compare.map((row, index) => (
            <tr key={row.athleteId} className={row.omission && !data.compare[index - 1]?.omission ? "rk-gap" : undefined}>
              <th scope="row">
                <SiteLink href={`/players/${row.athleteId}`}>{row.name}</SiteLink> <span className="rk-code">{row.team}</span>
              </th>
              <td>
                <b>{row.rank ?? "–"}</b>
              </td>
              <td>{row.mediaRank === null ? "–" : `${row.mediaRank} (${fixed(row.mediaMean, 1)})`}</td>
              <td>
                {row.score548Rank ?? (
                  <>
                    –<sup aria-hidden>†</sup>
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="v-note">
        Media consensus: place by mean rank across the six preseason lists, among players on at least three; the mean is in brackets. 548 score
        in the pool: his place among the {data.poolSize} pool players by today&apos;s experimental 548 score.
        {outside ? " † Outside the reference pool, so no pool rank." : ""} The rows after the gap are the players named under &ldquo;Not on the list&rdquo;.
      </p>
    </div>
  );
}

function VariantRow({ variant }: { variant: VariantView }) {
  const names = (rows: Array<{ name: string; rank: number | null }>) =>
    rows.length ? rows.map((row) => `${row.name} (${row.rank === null ? "outside the top 30" : ordinal(row.rank)})`).join(", ") : "nobody";
  return (
    <li>
      <div>
        <h3>{variant.label}</h3>
        <p className="v-gray">{variant.changes}</p>
      </div>
      <div>
        <dl>
          <dt>Enter the top 20</dt>
          <dd>{names(variant.enter)}</dd>
          <dt>Leave it</dt>
          <dd>{names(variant.leave)}</dd>
          <dt>Biggest moves</dt>
          <dd>{variant.moves.length ? variant.moves.map((move) => `${move.name} ${move.from} → ${move.to}`).join(", ") : "none"}</dd>
          <dt>Top five</dt>
          <dd>
            {variant.top5.map((row, index) => (
              <Fragment key={row.name}>
                {index > 0 ? " · " : ""}
                <span>
                  {index + 1}. {row.name} {row.score.toFixed(2)}
                </span>
              </Fragment>
            ))}
          </dd>
        </dl>
        <OpenRow summary={<b>The full top 30</b>}>
          <table className="v-table rk-tight rk-wrap">
            <caption className="sr-only">{variant.label}: top 30</caption>
            <thead>
              <tr>
                <th scope="col" className="v-left rk-n">
                  Rank
                </th>
                <th scope="col" className="v-left">
                  Player
                </th>
                <th scope="col">Score</th>
                <th scope="col">Published rank</th>
              </tr>
            </thead>
            <tbody>
              {variant.list.map((row) => (
                <tr key={row.athleteId}>
                  <td className="v-left">{row.rank}</td>
                  <th scope="row">
                    {row.name} <span className="rk-code">{row.team}</span>
                  </th>
                  <td>{row.score.toFixed(2)}</td>
                  <td>{row.publishedRank ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </OpenRow>
      </div>
    </li>
  );
}

/** One part of the method: its heading at the left, its words at the right, from 1024px. */
function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rk-part">
      <h3>{title}</h3>
      <div>{children}</div>
    </div>
  );
}

function Method() {
  const m = data.method;
  const join = (items: string[]) => items.join("; ");
  return (
    <div className="v-prose">
      <Part title="The question">
        <p>
          &ldquo;{data.question}&rdquo; Current ability, shown by a recency-weighted record from 2023-24 to {data.throughLabel}. Not career
          achievement, contract value or future potential. A player ruled out for the whole season would be left off and listed separately
          (nobody is this edition). A player who is hurt today is ranked as if healthy, because that is what the question asks; his status is
          shown on his card and in the status section.
        </p>
      </Part>

      <Part title="Evidence weighting">
        <ul>
          <li>
            A season&apos;s evidence weighs its recency factor times the minutes played: {join(m.recency.map((row) => `${row.season} ${row.factor}`))}.
          </li>
          <li>In Impact, a playoff minute counts as {m.playoffMinuteFactor} regular-season minutes of its season.</li>
          <li>
            Age curve (Impact&apos;s seasonal metrics only): each older season is moved to today&apos;s age by adding, per season of gap, the
            adjustment for his age in that season, in points per 100 possessions of the 548 box rating:{" "}
            {join(m.ageBands.map((band) => `${band.label} ${band.adjustment > 0 ? "+" : ""}${band.adjustment}`))}. For every other metric the adjustment is
            multiplied by that metric&apos;s spread in the pool over the 548 box rating&apos;s, both measured before any age adjustment, so the curve moves
            each metric by the same share of its spread ({join(m.ageScales.map((row) => `${row.label} × ${row.scale.toFixed(2)}`))}).
          </li>
          <li>
            Shrinkage: a weighted value is pulled toward the pool mean, shrunk = mean + (value − mean) × W / (W + k), with k = {m.shrinkK.toLocaleString("en-US")} weighted
            minutes ({m.onOffShrinkK.toLocaleString("en-US")} for on/off, which is noisier; {m.teamSuccessShrinkGames} weighted games for team success;{" "}
            {m.liftShrinkMinutes.toLocaleString("en-US")} playoff minutes for playoff lift).
          </li>
          <li>
            The reference pool is each team&apos;s top eight players by weighted minutes, {data.poolSize} players. Every z-score is against it. A player
            outside it is scored on the same scale but has no pool rank.
          </li>
        </ul>
      </Part>

      <Part title="The four pillars (100 points of weight)">
        {m.pillars.map((pillar) => (
          <p key={pillar.key}>
            <b>
              {pillar.name}, {pillar.weight}.
            </b>{" "}
            {pillar.components.map((component) => `${component.label} ${component.weight}`).join(", ")}.
            {pillar.key === "impact" ? (
              <>
                {" "}
                Each metric becomes a pool z-score; a family is the weighted mean of its available metrics; a missing family&apos;s weight is
                split between the others.{" "}
                {m.impactFamilies.map((family) => `${family.label}: ${family.metrics.map((metric) => `${metric.label}${metric.weight !== 1 ? ` (half weight)` : ""}`).join(", ")}`).join(". ")}.
                Running metrics (a system&apos;s own current estimate) are taken as they are today; seasonal ones are recency-weighted, age-adjusted
                and shrunk.
              </>
            ) : null}
            {pillar.key === "production" ? " Scoring is points per 75 possessions times true shooting relative to the league; playmaking is assists minus turnovers per 75. No box composite here: that is in Impact." : null}
            {pillar.key === "winning" ? (
              <>
                {" "}
                Credited team success: per team-season, (opponent-adjusted team net per 100 in the games he played + 10) × his credit share. Credit share
                starts from his rating minus his team&apos;s minutes-weighted average rating, so a good team&apos;s quality is not credited to every player on
                it a second time; then (that rating + 2) × minutes, positives only, over the same for his team&apos;s top eight, with the 548 box rating and
                with BPM, averaged. Playoff resume: series won in the 2024, 2025 and 2026 playoffs, each × round value (
                {join(m.resume.rounds.map((row) => `${row.round.toLowerCase()} ${row.value}`))}) × his playoff credit share, built the same way on the playoff
                team&apos;s average × recency ({join(m.resume.recency.map((row) => `${row.season} ${row.factor}`))}). Playoff lift: playoff BPM minus the expectation{" "}
                {m.lift.a} + {m.lift.b} × the same season&apos;s regular-season BPM (fitted once on {m.lift.n} player-runs and frozen), minutes-weighted across runs
                and shrunk.
              </>
            ) : null}
            {pillar.key === "eyeTest" ? (
              <>
                {" "}
                Awards: {m.awards.allNbaWeight} × All-NBA share + {m.awards.mvpWeight} × MVP share, {join(m.awards.seasons.map((row) => `${row.season} at ${row.weight}`))}; a
                season under {m.awards.minGames} games with no votes is skipped. Media: 1 − ln(mean rank) / ln({m.unrankedRank}) over six lists (
                {m.mediaLists.map((list) => list.outlet).join(", ")}), {m.unrankedRank} for a list that leaves him out. Both come from people who watch the games;
                nobody on this project watches film, so this pillar is not film study.
              </>
            ) : null}
          </p>
        ))}
      </Part>

      <Part title="The score">
        <p>
          Score = {m.base} + c × Σ weight × pool score. The scale constant c = {m.c} is frozen: it was set once so the top score is{" "}
          {m.targetTop.toFixed(1)}. Playoff resume, awards and media are zero for most players, so they use an anchored scale whose best in the pool
          sits near +{m.anchoredTop}. Positive Impact and Production points are multiplied by the load factor L = min(1, m / {m.loadMinutes}), m the
          recency-weighted minutes per game played, so a per-possession rate earned in short minutes counts for less. Each part is rounded to the
          hundredth first, so every card&apos;s sum is exact. The rank follows the published score exactly: there is no hidden editorial adjustment.
        </p>
      </Part>

      <Part title="The 548 score on the cards">
        <ScoreLabels />
      </Part>

      <Part title="Two amendments after the first draft">
        <ul>
          <li>
            A. Playoff lift is measured against the fitted expectation above, because playoff BPM regresses toward the mean: the plain difference
            charged the best regular-season players for nothing. Each card shows expected and actual.
          </li>
          <li>
            B. The load factor above, so that a few strong minutes a night do not count like a starter&apos;s. A player at {m.loadMinutes} minutes or more
            is unaffected.
          </li>
        </ul>
      </Part>

      <Part title="Stated limits">
        <ul>
          <li>Credit share is built partly from the 548 score, so part of Winning repeats Impact.</li>
          <li>MVP voting follows team wins, so awards voting carries some hidden team-success weight.</li>
          <li>Games missed cost nothing. A player who misses a third of every season is ranked on what he does when he plays.</li>
          <li>The 548 score itself is experimental and not a reliable ranking of players on its own; here it is one input among several.</li>
        </ul>
      </Part>

      <Part title="What this is not">
        <ul>
          <li>
            There is no registered test. Nothing here is validated or predictive: it is a stated way of weighing evidence, not a forecast, and it
            feeds nothing else on 548.
          </li>
          <li>
            Gaps under about a point mean little: places 20 to 22 are within {m.gap20to22.toFixed(2)} points.
          </li>
          <li>
            The criteria were written by the AI models that build 548 (Claude Fable and Claude Opus) and revised once, for this version of the
            edition, after review. The weights are a choice; the section above shows what other weights change.
          </li>
        </ul>
      </Part>

      <Part title="Sources">
        <ul>
          {data.sources.map((source) => (
            <li key={source.name}>
              {source.url.startsWith("/") ? (
                <SiteLink href={source.url}>
                  {source.name}
                </SiteLink>
              ) : (
                <a href={source.url} rel="noreferrer">
                  {source.name}
                </a>
              )}
              : {source.what}.
            </li>
          ))}
          <li>
            Preseason lists:{" "}
            {m.mediaLists.map((list, index) => (
              <span key={list.id}>
                {index > 0 ? ", " : ""}
                <a href={list.url} rel="noreferrer">
                  {list.outlet}
                </a>
              </span>
            ))}
            .
          </li>
        </ul>
        <p className="v-gray">
          The photographs are ESPN headshots. Figures run through {data.throughLabel}; statuses are as of {data.status.asOf}. This edition is
          frozen.
        </p>
      </Part>
    </div>
  );
}

export default function TopTwentyPage() {
  const outsidePool = data.justMissed.some((row) => !row.inPool);
  return (
    <>
      <PageStamp generatedAt={null} />
      <main className="pp-container rk-article">
        <nav aria-label="Breadcrumb" className="rk-crumb">
          <SiteLink href="/rankings#top-20">
            <span aria-hidden>← </span>
            Rankings
          </SiteLink>
        </nav>
        <PageTitle title="The 548 Top 20" note={data.standfirst} />

        <section aria-labelledby="question-title" className="rk-opening">
          <SectionHead id="question-title" title={data.question} note={`${data.editionLabel} edition, figures through ${data.throughLabel}`} />
          <div className="v-duo">
            <div>
              <Prose paragraphs={data.intro} />
              <p className="v-note">
                This is an editorial ranking, not a forecast. The 548 score is one input among several. Method and limits are{" "}
                <a href="#method">at the foot of the page</a>.
              </p>
            </div>
            <TopThree />
          </div>
        </section>

        <section aria-labelledby="changed-title" className="v-sec">
          <SectionHead id="changed-title" title="What changed since the December 1 edition" />
          <Prose paragraphs={data.changes} columns />
        </section>

        <section aria-labelledby="built-title" className="v-sec rk-built">
          <SectionHead id="built-title" title="How the score is built" right={<TextLink href="#method">Full method</TextLink>} />
          <Figures columns={4} phoneColumns={2}>
            {data.method.pillars.map((pillar) => (
              <Figure
                key={pillar.key}
                value={pillar.weight}
                label={
                  <>
                    <b>
                      <i aria-hidden style={{ background: PILLAR_SHADES[pillar.key] }} />
                      {pillar.name}
                    </b>
                    {PILLAR_LINES[pillar.key]}
                  </>
                }
              />
            ))}
          </Figures>
          <p className="rk-intro">
            Each pillar&apos;s points are measured against the {data.poolSize} players who make up every team&apos;s top eight.{" "}
            <b>50 is an average rotation player</b>; the best sit in the 90s. A player who is out today is ranked at full health.
          </p>
        </section>

        <section aria-labelledby="glance-title" className="v-sec">
          <SectionHead id="glance-title" title="The list at a glance" note="Rank, player, team, score" />
          <Glance />
        </section>

        <section aria-labelledby="list-title" className="v-sec">
          <SectionHead id="list-title" title="The 20, from first" />
          <aside id={SCORE_NOTE_ID} aria-label="The 548 score on these cards" className="rk-score-note">
            <p>
              <b>The 548 score and 548 impact on each card</b>
            </p>
            <div className="rk-notes">
              <ScoreLabels />
            </div>
          </aside>
          {data.cards.map((card) => (
            <PlayerCard key={card.athleteId} card={card} c={data.method.c} />
          ))}
        </section>

        <section aria-labelledby="missed-title" className="v-sec">
          <SectionHead id="missed-title" title="Just missed" note="21 to 30" />
          <JustMissed />
          {outsidePool ? (
            <p className="v-note">
              † Outside the {data.poolSize}-player reference pool (not in his team&apos;s top eight by weighted minutes): scored on the same scale,
              but given no pool rank.
            </p>
          ) : null}
        </section>

        <section aria-labelledby="disagree-title" className="v-sec">
          <SectionHead id="disagree-title" title="Where the numbers and the watchers disagree" />
          <div className="v-duo rk-disagree">
            <div>
              <Prose paragraphs={data.disagreements} />
              <h3 className="rk-h3">Not on the list</h3>
              <ul className="rk-people">
                {data.omissions.map((row) => (
                  <li key={row.athleteId}>
                    <SiteLink href={`/players/${row.athleteId}`}>{row.name}</SiteLink>{" "}
                    <span className="rk-code">
                      {row.team}, {row.rank ? ordinal(row.rank) : "unranked"}, {fixed(row.score, 2)}
                    </span>
                    <p>{row.note}</p>
                  </li>
                ))}
              </ul>
            </div>
            <CompareTable />
          </div>
        </section>

        <section aria-labelledby="status-title" className="v-sec">
          <SectionHead id="status-title" title="Status" note={`As of ${data.status.asOf}`} />
          <p className="rk-intro">
            The question asks who you would want at full health, so being out today costs a player nothing here. These players on the page were
            out on the edition date. {data.status.outForSeason.length === 0 ? "Nobody is ruled out for the whole season." : ""}
          </p>
          <ul className="rk-people rk-people-three">
            {data.status.players.map((row) => (
              <li key={row.athleteId}>
                <SiteLink href={`/players/${row.athleteId}`}>{row.name}</SiteLink>{" "}
                <span className="rk-code">
                  {row.team}, {ordinal(row.rank)}
                </span>
                <p>{row.note}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="variants-title" className="v-sec">
          <SectionHead id="variants-title" title="If you weigh it differently" note="Same engine, one rule changed" />
          <p className="rk-intro">
            Each row reruns the published formula on the same inputs with one change; weights always add up to 100. Each variant is rescaled so
            its top player is 98, so compare scores within a row, not across rows. The ranks do not depend on the scale.
          </p>
          <ul className="rk-variants">
            {data.variants.map((variant) => (
              <VariantRow key={variant.id} variant={variant} />
            ))}
          </ul>
        </section>

        <section aria-labelledby="method-title" id="method" className="v-sec">
          <SectionHead id="method-title" title="Method and limits" note={`Criteria v2, ${data.editionLabel}`} />
          <Method />
        </section>
      </main>
    </>
  );
}
