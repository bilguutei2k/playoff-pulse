import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { TableScroll } from "@/components/layout/TableScroll";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { SectionHeading } from "@/components/live/SectionHeading";
import { TeamLink } from "@/components/live/TeamLink";
import { PILLAR_KEYS, PILLAR_NAMES, type PageData, type VariantView } from "@/lib/rankings/page-data";
import pageJson from "../../../data/rankings/2026-12/page.json";
import { fixed, ordinal } from "./format";
import { IMPACT_LABEL, SCORE_LABEL } from "@/lib/season/player-stats";
import { teamColor } from "@/lib/view/teams";
import { Headshot, PlayerCard, SCORE_NOTE_ID } from "./PlayerCard";

// The 548 Top 20, December 2026 edition: an editorial ranking from a published formula. The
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
  eyeTest: "Judgment from people who watch: awards voting, six preseason top-100 lists, and a small graded trait panel.",
};

function Prose({ paragraphs }: { paragraphs: string[] }) {
  return (
    <div className="grid max-w-[68ch] gap-4 text-17 leading-[1.6] text-ink">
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

/** The top three as tiles linking to their cards. */
function TopThree({ className = "" }: { className?: string }) {
  return (
    <ol className={`grid grid-cols-3 gap-2 sm:gap-3 ${className}`} aria-label="The top three">
      {data.cards.slice(0, 3).map((card) => (
        <li key={card.athleteId}>
          <a href={`#rank-${card.rank}`} className="t20-tile group flex h-full flex-col bg-wash text-ink">
            <Headshot src={card.headshot} name={card.name} initials={card.initials} width={208} eager className="t20-tile-photo" />
            <span className="flex items-baseline gap-2 px-2 pt-2 sm:px-3">
              <span className="figure num text-26 sm:text-32">{card.rank}</span>
              <span className="num ml-auto text-15 font-bold sm:text-17">{card.score.toFixed(1)}</span>
            </span>
            <span className="flex-1 px-2 pb-2.5 pt-1 text-13 font-semibold leading-tight group-hover:underline sm:px-3 sm:text-15">{card.name}</span>
            <span aria-hidden className="block h-1" style={{ background: teamColor(card.teamId) }} />
          </a>
        </li>
      ))}
    </ol>
  );
}

function Glance() {
  const halves = [data.cards.slice(0, 10), data.cards.slice(10, 20)];
  return (
    <div className="grid gap-x-10 md:grid-cols-2">
      {halves.map((half, index) => (
        <ol key={index} start={index * 10 + 1} className={`t20-glance ${index === 1 ? "max-md:border-t-0" : ""}`}>
          {half.map((card) => (
            <li key={card.athleteId} className="grid grid-cols-[2rem_minmax(0,1fr)_auto_3.2rem] items-center gap-x-3 border-b border-line py-2">
              <span className="num text-15 font-extrabold">{card.rank}</span>
              <a href={`#rank-${card.rank}`} className="truncate text-15 font-semibold text-ink hover:underline">
                {card.name}
              </a>
              <TeamLink teamId={card.teamId} form="code" logo={16} className="text-13 text-ink-2" />
              <span className="num text-right text-15 font-bold">{card.score.toFixed(1)}</span>
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}

function JustMissed() {
  return (
    <ol className="grid">
      {data.justMissed.map((row) => (
        <li key={row.athleteId} className="grid grid-cols-[2.2rem_4rem_minmax(0,1fr)] gap-x-3 border-b border-line py-4 sm:grid-cols-[2.6rem_5.5rem_minmax(0,1fr)]">
          <span className="num pt-0.5 text-21 font-extrabold">{row.rank}</span>
          <Headshot src={row.headshot} name={row.name} initials={row.initials} width={88} className="t20-row-photo" />
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <SiteLink href={`/players/${row.athleteId}`} className="players-name text-17 font-bold text-ink">
                {row.name}
              </SiteLink>
              <TeamLink teamId={row.teamId} form="code" logo={16} className="text-14 text-ink-2" />
              <span className="num text-17 font-bold">{row.score.toFixed(1)}</span>
              {!row.inPool ? (
                <span className="text-13 text-ink-2">
                  <sup aria-hidden>†</sup>
                  <span className="sr-only">(outside the reference pool, see the note below)</span>
                </span>
              ) : null}
            </p>
            <p className="num mt-1 text-13 text-ink-2">
              {PILLAR_KEYS.map((key) => `${PILLAR_NAMES[key]} ${fixed(row.pillars[key], 2)}`).join(" · ")}
            </p>
            {row.note ? <p className="mt-1.5 max-w-[68ch] text-15 leading-6">{row.note}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function CompareTable() {
  const outside = data.compare.some((row) => row.score548Rank === null);
  return (
    <>
      <TableScroll label="Our rank against the watchers">
        <table className="tb players-tb min-w-[40rem]">
          <caption className="sr-only">For the top 30 and the players named below: our rank, the rank before the trait panel, the media consensus place and the 548 score&apos;s place in the pool.</caption>
          <thead>
            <tr>
              <th scope="col">Player</th>
              <th scope="col" className="nm">Our rank</th>
              <th scope="col" className="nm">Before the panel</th>
              <th scope="col" className="nm">Media consensus</th>
              <th scope="col" className="nm">548 score in the pool</th>
            </tr>
          </thead>
          <tbody>
            {data.compare.map((row, index) => (
              <tr key={row.athleteId} className={row.omission && !data.compare[index - 1]?.omission ? "gap" : undefined}>
                <th scope="row" className="text-left font-normal">
                  <SiteLink href={`/players/${row.athleteId}`} className="players-name font-semibold text-ink">
                    {row.name}
                  </SiteLink>{" "}
                  <span className="text-13 text-ink-2">{row.team}</span>
                </th>
                <td className="nm font-semibold">{row.rank ?? "–"}</td>
                <td className="nm">{row.prePanelRank ?? "–"}</td>
                <td className="nm">{row.mediaRank === null ? "–" : `${row.mediaRank} (${fixed(row.mediaMean, 1)})`}</td>
                <td className="nm">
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
      </TableScroll>
      <p className="mt-2 max-w-[68ch] text-13 text-ink-2">
        Media consensus: place by mean rank across the six preseason lists, among players on at least three; the mean is in brackets. 548
        score in the pool: his place among the {data.poolSize} pool players by today&apos;s experimental 548 score.
        {outside ? " † Outside the reference pool, so no pool rank." : ""} The rows after the gap are the players named under &ldquo;Not on the list&rdquo;.
      </p>
    </>
  );
}

function VariantRow({ variant }: { variant: VariantView }) {
  const names = (rows: Array<{ name: string; rank: number | null }>) =>
    rows.length ? rows.map((row) => `${row.name} (${row.rank === null ? "outside the top 30" : ordinal(row.rank)})`).join(", ") : "nobody";
  return (
    <li className="border-b border-line py-5">
      <h3 className="text-17 font-bold">{variant.label}</h3>
      <p className="mt-1 max-w-[68ch] text-14 leading-6 text-ink-2">{variant.changes}</p>
      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-14 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <dt className="text-ink-2">Enter the top 20</dt>
        <dd>{names(variant.enter)}</dd>
        <dt className="text-ink-2">Leave it</dt>
        <dd>{names(variant.leave)}</dd>
        <dt className="text-ink-2">Biggest moves</dt>
        <dd>{variant.moves.length ? variant.moves.map((move) => `${move.name} ${move.from} → ${move.to}`).join(", ") : "none"}</dd>
        <dt className="text-ink-2">Top five</dt>
        <dd className="num">{variant.top5.map((row, index) => `${index + 1}. ${row.name} ${row.score.toFixed(2)}`).join(" · ")}</dd>
      </dl>
      <details className="t20-details mt-3">
        <summary className="t20-summary t20-summary-sm">The full top 30</summary>
        <TableScroll label={`${variant.label}: top 30`}>
          <table className="tb tb-tight mt-2 min-w-[26rem] max-w-[36rem]">
            <thead>
              <tr>
                <th scope="col" className="nm">Rank</th>
                <th scope="col">Player</th>
                <th scope="col" className="nm">Score</th>
                <th scope="col" className="nm">Published rank</th>
              </tr>
            </thead>
            <tbody>
              {variant.list.map((row) => (
                <tr key={row.athleteId}>
                  <td className="nm">{row.rank}</td>
                  <th scope="row" className="text-left font-normal">
                    {row.name} <span className="text-13 text-ink-2">{row.team}</span>
                  </th>
                  <td className="nm">{row.score.toFixed(2)}</td>
                  <td className="nm">{row.publishedRank ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </details>
    </li>
  );
}

function H3({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-8 text-17 font-bold text-ink">{children}</h3>;
}

function Method() {
  const m = data.method;
  const opus = data.variants.find((variant) => variant.id === "opus");
  const join = (items: string[]) => items.join("; ");
  return (
    <div className="t20-method grid max-w-[72ch] text-15 leading-[1.6] text-ink">
      <H3>The question</H3>
      <p>
        &ldquo;{data.question}&rdquo; Current ability, shown by a recency-weighted record from 2023-24 to {data.throughLabel}. Not career
        achievement, contract value or future potential. A player ruled out for the whole season would be left off and listed separately
        (nobody is this edition). Durability is handled by the availability factor, not by guessing who will be healthy in April.
      </p>

      <H3>Evidence weighting</H3>
      <ul>
        <li>
          A season&apos;s evidence weighs its recency factor times the minutes played: {join(m.recency.map((row) => `${row.season} ${row.factor}`))}.
        </li>
        <li>In Impact, a playoff minute counts as {m.playoffMinuteFactor} regular-season minutes of its season.</li>
        <li>
          Age curve (Impact metrics only, points per 100 possessions): each older season is moved to today&apos;s age by adding, per season of
          gap, the adjustment for his age in that season: {join(m.ageBands.map((band) => `${band.label} ${band.adjustment > 0 ? "+" : ""}${band.adjustment}`))}.
        </li>
        <li>
          Shrinkage: a weighted value is pulled toward the pool mean, shrunk = mean + (value − mean) × W / (W + k), with k = {m.shrinkK.toLocaleString("en-US")} weighted
          minutes ({m.onOffShrinkK.toLocaleString("en-US")} for on/off, which is noisier; {m.teamSuccessShrinkGames} weighted games for team success; {m.liftShrinkMinutes} playoff minutes for playoff lift).
        </li>
        <li>
          The reference pool is each team&apos;s top eight players by weighted minutes, {data.poolSize} players. Every z-score is against it. A player
          outside it is scored on the same scale but has no pool rank.
        </li>
      </ul>

      <H3>The four pillars (100 points of weight)</H3>
      {m.pillars.map((pillar) => (
        <p key={pillar.key} className="mt-3">
          <span className="font-bold">
            {pillar.name}, {pillar.weight}.
          </span>{" "}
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
              Credited team success: per team-season, (opponent-adjusted team net per 100 in the games he played + 10) × his credit share, where credit
              share is (rating + 2) × minutes over the same for his team&apos;s top eight, with the 548 box rating and with BPM, averaged. Playoff resume:
              series won in the 2024, 2025 and 2026 playoffs, each × round value ({join(m.resume.rounds.map((row) => `${row.round.toLowerCase()} ${row.value}`))}) × playoff credit
              share × recency ({join(m.resume.recency.map((row) => `${row.season} ${row.factor}`))}). Playoff lift: playoff BPM minus the expectation {m.lift.a} + {m.lift.b} × the same
              season&apos;s regular-season BPM (fitted once on {m.lift.n} player-runs and frozen), minutes-weighted across runs and shrunk.
            </>
          ) : null}
          {pillar.key === "eyeTest" ? (
            <>
              {" "}
              Awards: {m.awards.allNbaWeight} × All-NBA share + {m.awards.mvpWeight} × MVP share, {join(m.awards.seasons.map((row) => `${row.season} at ${row.weight}`))}; a
              season under {m.awards.minGames} games with no votes is skipped. Media: 1 − ln(mean rank) / ln({m.unrankedRank}) over six lists (
              {m.mediaLists.map((list) => list.outlet).join(", ")}), {m.unrankedRank} for a list that leaves him out. Trait panel: scalability next to other stars, playoff
              translatability and defensive versatility, each 0 to 10, graded for about 40 candidates; points = (mean of the three − {m.panel.center}) × {m.panel.pointsPerGrade},
              bounded at ±{m.panel.bound}.
            </>
          ) : null}
        </p>
      ))}

      <H3>The score</H3>
      <p>
        Score = {m.base} + c × Σ weight × pool score, plus the panel&apos;s points in the eye test, then the availability and out-long costs. The
        scale constant c = {m.c} is frozen: it was set once so the top score before panel points is {m.targetTopPrePanel.toFixed(1)}, without the
        status rulings or the panel. Playoff resume, awards and media are zero for most players, so they use an anchored scale whose best in the
        pool sits near +{m.anchoredTop}. Each part is rounded to the hundredth first, so every card&apos;s sum is exact. The rank follows the published
        score exactly: there is no hidden editorial adjustment.
      </p>

      <H3>The 548 score on the cards</H3>
      <div className="mt-2 grid gap-2">
        <ScoreLabels />
      </div>

      <H3>Three amendments after the first draft</H3>
      <ul>
        <li>
          A. Playoff lift is measured against the fitted expectation above, because playoff BPM regresses toward the mean: the plain difference
          charged the best regular-season players for nothing. Each card shows expected and actual.
        </li>
        <li>
          B. Load factor: positive Impact and Production points are multiplied by L = min(1, m / {m.loadMinutes}), m the recency-weighted minutes per
          game played. A player at {m.loadMinutes} minutes or more is unaffected.
        </li>
        <li>
          C. Out long means an absence that has lasted, or is officially expected to last, more than six weeks in total, from verified
          reporting.
        </li>
      </ul>

      <H3>Availability, load and out long</H3>
      <p>
        The part of the score above {m.base} is multiplied by {m.availability.base} + {m.availability.slope} × A, where A is the recency-weighted share of
        team games played ({join(m.availability.seasons.map((row) => `${row.season} ${row.factor}`))}), with any one continuous absence counted as at most{" "}
        {m.availability.absenceCap} missed games. A player ruled out long has what remains above {m.base} multiplied by {m.availability.outLongFactor}, shown as its own
        cost and lifted when he returns.
      </p>

      <H3>Stated limits</H3>
      <ul>
        <li>Credit share is built partly from the 548 score, so part of Winning repeats Impact.</li>
        <li>MVP voting follows team wins, so awards voting carries some hidden team-success weight.</li>
        <li>The trait panel is two AI models (Claude Fable and Claude Opus) reading a stat sheet, not film study.</li>
        <li>The 548 score itself is experimental and not a reliable ranking of players on its own; here it is one input among several.</li>
      </ul>

      <H3>What this is not</H3>
      <ul>
        <li>
          There is no registered test. Nothing here is validated or predictive: it is a stated way of weighing evidence, not a forecast, and it
          feeds nothing else on 548.
        </li>
        <li>
          The trait panel is two AI models, Claude Fable and Claude Opus, reading the same stat sheet, not film study. Claude Fable had seen
          the draft order before grading; Claude Opus had not. The sheet shows playoff changes, not playoff levels, so a very efficient
          scorer&apos;s drop looks worse than it is.
        </li>
        <li>
          Gaps under about a point mean little: places 20 to 22 are within {m.gap20to22.toFixed(2)} points.
        </li>
        <li>
          The criteria were agreed between two AI models, Claude Fable and Claude Opus, with one standing disagreement: Opus wanted the
          playoff resume at 4 points with the difference going to Impact; Fable kept 6 because the brief was to prioritise winning players.
          {opus
            ? ` At 4, ${opus.enter.map((row) => row.name).join(" and ") || "nobody"} would enter the top 20 and ${opus.leave.map((row) => row.name).join(" and ") || "nobody"} would leave it${opus.moves.length > 1 ? `; ${opus.moves.slice(1).map((move) => `${move.name} ${move.from} → ${move.to}`).join(", ")}` : ""}.`
            : ""}
        </li>
        <li>
          Before the panel the order at the top was {m.prePanelTop.map((row) => `${row.name} ${row.score.toFixed(2)}`).join(", ")}: the panel decides
          first place.
        </li>
      </ul>
      {data.limits.graderNotes.length ? (
        <p className="mt-3 text-14 text-ink-2">
          The graders&apos; own notes on their limits: {data.limits.graderNotes.map((row) => `${row.grader}: “${row.note}”`).join(" ")}
        </p>
      ) : null}

      <H3>Sources</H3>
      <ul>
        {data.sources.map((source) => (
          <li key={source.name}>
            {source.url.startsWith("/") ? (
              <SiteLink href={source.url} className="pp-link">
                {source.name}
              </SiteLink>
            ) : (
              <a href={source.url} className="pp-link" rel="noreferrer">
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
              <a href={list.url} className="pp-link" rel="noreferrer">
                {list.outlet}
              </a>
            </span>
          ))}
          .
        </li>
      </ul>
      <p className="mt-3 text-14 text-ink-2">
        The photographs are ESPN headshots. Figures run through {data.throughLabel}; statuses are as of {data.status.asOf}. This edition is
        frozen.
      </p>
    </div>
  );
}

export default function TopTwentyPage() {
  const outsidePool = data.justMissed.some((row) => !row.inPool);
  return (
    <>
      <PageStamp generatedAt={null} />
      <main className="pp-container t20 pb-4 pt-7 sm:pt-11">
        <header className="grid grid-cols-[minmax(0,1fr)] gap-x-12 lg:grid-cols-[minmax(0,72ch)_minmax(0,1fr)]">
          <div className="min-w-0">
          <p className="text-15 text-ink-2">
            {data.editionLabel} edition · figures through {data.throughLabel}
          </p>
          <h1 className="headline mt-2.5 text-46 lg:text-56">The 548 Top 20</h1>
          <p className="mt-4 text-21 font-medium leading-[1.4] text-ink">{data.standfirst}</p>
          <TopThree className="mt-6 lg:hidden" />
          <p className="t20-question mt-6">
            <span className="block text-13 font-semibold text-ink-2">The question</span>
            <span className="mt-1 block text-21 font-bold leading-[1.35]">{data.question}</span>
          </p>
          <p className="mt-5 text-14 leading-6 text-ink-2">
            This is an editorial ranking, not a forecast. The 548 score is one input among several. Method and limits are{" "}
            <a href="#method" className="pp-link">
              at the foot of the page
            </a>
            .
          </p>
          <div className="mt-7">
            <Prose paragraphs={data.intro} />
          </div>
          </div>
          <div className="hidden lg:block">
            <p className="mt-1 text-13 font-semibold text-ink-2">The top three</p>
            <TopThree className="mt-3" />
          </div>
        </header>

        <section aria-labelledby="built-title" className="mt-14">
          <SectionHeading id="built-title" title="How the score is built" note={<a href="#method">Full method</a>} />
          <ul className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {data.method.pillars.map((pillar) => (
              <li key={pillar.key} className="border-t border-line pt-3">
                <p className="flex items-baseline gap-2">
                  <span className="figure num text-46">{pillar.weight}</span>
                  <span className="text-17 font-bold">{pillar.name}</span>
                </p>
                <p className="mt-2 text-14 leading-6 text-ink-2">{PILLAR_LINES[pillar.key]}</p>
              </li>
            ))}
          </ul>
          <p className="mt-5 max-w-[72ch] text-15 leading-6">
            Each pillar&apos;s points are measured against the {data.poolSize} players who make up every team&apos;s top eight. <strong>50 is an average rotation player</strong>;
            the best sit in the 90s. Availability then takes its share off the part above 50.
          </p>
        </section>

        <section aria-labelledby="glance-title" className="mt-14">
          <SectionHeading id="glance-title" title="The list at a glance" note="Rank, player, team, score" />
          <div className="mt-4">
            <Glance />
          </div>
        </section>

        <section aria-labelledby="list-title" className="mt-14">
          <h2 id="list-title" className="sr-only">
            The 20, from first
          </h2>
          <aside id={SCORE_NOTE_ID} aria-label="The 548 score on these cards" className="mb-10 max-w-[80ch] scroll-mt-[calc(var(--mast)+8px)] border-l-2 border-line py-1 pl-4 text-13 leading-5 text-ink-2">
            <p className="mb-1 font-semibold text-ink">The 548 score and 548 impact on each card</p>
            <div className="grid gap-1">
              <ScoreLabels />
            </div>
          </aside>
          <div className="grid gap-16">
            {data.cards.map((card) => (
              <PlayerCard key={card.athleteId} card={card} c={data.method.c} />
            ))}
          </div>
        </section>

        <section aria-labelledby="missed-title" className="mt-16">
          <SectionHeading id="missed-title" title="Just missed" note="21 to 30" />
          <JustMissed />
          {outsidePool ? (
            <p className="mt-3 max-w-[68ch] text-13 text-ink-2">
              † Outside the {data.poolSize}-player reference pool (not in his team&apos;s top eight by weighted minutes): scored on the same scale,
              but given no pool rank.
            </p>
          ) : null}
        </section>

        <section aria-labelledby="disagree-title" className="mt-16">
          <SectionHeading id="disagree-title" title="Where the numbers and the watchers disagree" />
          <div className="mt-5">
            <Prose paragraphs={data.disagreements} />
          </div>
          <div className="mt-8">
            <CompareTable />
          </div>
          <h3 className="mt-10 text-17 font-bold">Not on the list</h3>
          <ul className="mt-3 grid gap-x-12 gap-y-4 lg:grid-cols-2">
            {data.omissions.map((row) => (
              <li key={row.athleteId} className="text-15 leading-6">
                <SiteLink href={`/players/${row.athleteId}`} className="players-name font-bold text-ink">
                  {row.name}
                </SiteLink>{" "}
                <span className="text-13 text-ink-2">
                  {row.team}, {row.rank ? ordinal(row.rank) : "unranked"}, {fixed(row.score, 2)}
                </span>
                <span className="block">{row.note}</span>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="status-title" className="mt-16">
          <SectionHeading id="status-title" title="Status" note={`As of ${data.status.asOf}`} />
          <p className="mt-2 max-w-[72ch] text-15 leading-6">
            {data.status.rule} A player ruled out long keeps his place in the list, but what remains of his score above 50 after availability is
            multiplied by {data.method.availability.outLongFactor}. {data.status.outForSeason.length === 0 ? "Nobody is ruled out for the whole season." : ""}
          </p>
          <TableScroll label="Out long" className="mt-5">
            <table className="tb min-w-[44rem]">
              <thead>
                <tr>
                  <th scope="col">Out long</th>
                  <th scope="col" className="nm">Rank</th>
                  <th scope="col">Injury</th>
                  <th scope="col">Expected back</th>
                  <th scope="col" className="nm">Cost</th>
                </tr>
              </thead>
              <tbody>
                {data.status.outLong.map((row) => (
                  <tr key={row.athleteId}>
                    <th scope="row" className="text-left align-top font-normal">
                      <SiteLink href={`/players/${row.athleteId}`} className="players-name font-semibold text-ink">
                        {row.name}
                      </SiteLink>{" "}
                      <span className="text-13 text-ink-2">{row.team}</span>
                    </th>
                    <td className="nm align-top">{row.rank}</td>
                    <td className="align-top text-14">
                      {row.note ?? row.injury}{" "}
                      <a href={row.source} className="pp-link text-13" rel="noreferrer">
                        Source, {row.sourceDate}
                      </a>
                    </td>
                    <td className="align-top text-14">{row.expectedReturn}</td>
                    <td className="nm align-top font-semibold">{row.cost.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          {data.status.others.length ? (
            <>
              <h3 className="mt-8 text-17 font-bold">Out or listed, not counted as out long</h3>
              <ul className="mt-3 grid gap-x-12 gap-y-3 lg:grid-cols-2">
                {data.status.others.map((row) => (
                  <li key={row.athleteId} className="text-15 leading-6">
                    <span className="font-bold">{row.name}</span> <span className="text-13 text-ink-2">{ordinal(row.rank)}</span>
                    <span className="block text-ink-2">{row.note}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>

        <section aria-labelledby="variants-title" className="mt-16">
          <SectionHeading id="variants-title" title="If you weigh it differently" note="Same engine, one rule changed" />
          <p className="mt-2 max-w-[72ch] text-15 leading-6">
            Each row reruns the published formula on the same inputs with one change. The scale constant, the playoff-lift fit and the panel&apos;s
            grades stay as published, and inside a pillar the components keep their proportions.
          </p>
          <ul className="mt-2">
            {data.variants.map((variant) => (
              <VariantRow key={variant.id} variant={variant} />
            ))}
          </ul>
        </section>

        <section aria-labelledby="method-title" id="method" className="mt-16 scroll-mt-[calc(var(--mast)+8px)]">
          <SectionHeading id="method-title" title="Method and limits" note={`Criteria v1, ${data.editionLabel}`} />
          <Method />
        </section>
      </main>
    </>
  );
}
