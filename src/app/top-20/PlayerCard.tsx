import Image from "next/image";
import { SiteLink } from "@/components/layout/SiteLink";
import { TableScroll } from "@/components/layout/TableScroll";
import { StatusTag } from "@/components/live/Badge";
import { TeamLink } from "@/components/live/TeamLink";
import { PILLAR_KEYS, PILLAR_NAMES, type Card, type WorkingGroup, type WorkingRow } from "@/lib/rankings/page-data";
import { IMPACT_LABEL, SCORE_LABEL } from "@/lib/season/player-stats";
import { formatRecord, teamColor } from "@/lib/view/teams";
import { fixed, ordinal, pct, poolPlace, signed, term } from "./format";

/** ESPN's headshots are 1040 × 760; the stored copies keep that shape. */
const RATIO = 760 / 1040;

/** A player's photograph at a fixed size, or a grey block with his initials when the file is missing. */
export function Headshot({ src, name, initials, width, eager = false, className = "" }: { src: string | null; name: string; initials: string; width: number; eager?: boolean; className?: string }) {
  const height = Math.round(width * RATIO);
  if (!src) {
    return (
      <span
        role="img"
        aria-label={name}
        className={`t20-initials inline-flex shrink-0 items-center justify-center bg-wash font-extrabold text-ink-2 ${className}`}
        style={{ width, height, fontSize: Math.round(width / 4.5) }}
      >
        {initials}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt={name}
      width={width}
      height={height}
      unoptimized
      loading={eager ? "eager" : "lazy"}
      className={`t20-photo block max-w-none shrink-0 bg-wash object-cover ${className}`}
    />
  );
}

function Meters({ card }: { card: Card }) {
  const color = teamColor(card.teamId);
  return (
    <dl className="mt-4 grid gap-y-2.5">
      {PILLAR_KEYS.map((key) => (
        <div key={key} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.6rem] items-center gap-x-3 sm:grid-cols-[7rem_minmax(0,1fr)_3.6rem_6.5rem]">
          <dt className="text-14 font-semibold text-ink">{PILLAR_NAMES[key]}</dt>
          <dd className="bar" aria-hidden>
            <i style={{ width: `${card.pillarShare[key] * 100}%`, background: color }} />
          </dd>
          <dd className="num text-right text-14 font-semibold">{fixed(card.arithmetic.pillars[key], 2)}</dd>
          <dd className="col-span-3 -mt-1.5 text-13 text-ink-2 sm:col-span-1 sm:mt-0">
            {card.pillarRanks[key] === null ? "outside the pool" : poolPlace(card.pillarRanks[key], card.poolSize)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Arithmetic({ card }: { card: Card }) {
  const a = card.arithmetic;
  return (
    <p className="num text-14 leading-6 text-ink">
      {[
        String(a.base),
        ...PILLAR_KEYS.map((key) => term(a.pillars[key], PILLAR_NAMES[key])),
        ...(a.availabilityCost > 0 ? [`− ${a.availabilityCost.toFixed(2)} availability`] : []),
        ...(a.outLongCost > 0 ? [`− ${a.outLongCost.toFixed(2)} out long`] : []),
      ].map((text) => (
        <span key={text}>
          <span className="whitespace-nowrap">{text}</span>{" "}
        </span>
      ))}
      <span className="whitespace-nowrap font-bold">= {a.score.toFixed(2)}</span>
    </p>
  );
}

const SEASON_COLUMNS = ["G", "Min", "Pts", "Reb", "Ast", "Stl", "Blk", "TS%", "3P%", "BPM", "EPM", "548 box", "548 on-court"];

function SeasonTable({ card }: { card: Card }) {
  return (
    <TableScroll label={`${card.name}: last three seasons`}>
      <table className="tb players-tb tb-tight min-w-[44rem]">
        <caption className="sr-only">{card.name}&apos;s regular seasons, per game.</caption>
        <thead>
          <tr>
            <th scope="col">Season</th>
            {SEASON_COLUMNS.map((label) => (
              <th key={label} scope="col" className="nm">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {card.seasons.map((row) => (
            <tr key={row.season}>
              <th scope="row" className="num text-left font-semibold">
                {row.season}
              </th>
              {[
                String(row.games),
                fixed(row.minutesPerGame),
                fixed(row.points),
                fixed(row.rebounds),
                fixed(row.assists),
                fixed(row.steals),
                fixed(row.blocks),
                pct(row.ts),
                pct(row.fg3),
                fixed(row.bpm),
                fixed(row.epm, 1),
                fixed(row.box548, 1),
                fixed(row.onCourt548, 1),
              ].map((value, index) => (
                <td key={SEASON_COLUMNS[index]} className={`nm ${index === 2 ? "font-semibold" : "text-ink-2"}`}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

function Score548({ card }: { card: Card }) {
  const s = card.score548;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3 border-t border-line pt-4 sm:grid-cols-[auto_minmax(0,1fr)]">
      <dl className="grid grid-cols-[auto_auto] content-start gap-x-4 gap-y-1 text-14">
        <dt className="text-ink-2">548 score today</dt>
        <dd className="num font-bold">{signed(s.score, 1)}</dd>
        <dt className="text-ink-2">box score / on the floor</dt>
        <dd className="num">
          {signed(s.box, 1)} / {signed(s.onCourt, 1)}
        </dd>
        <dt className="text-ink-2">place in the pool</dt>
        <dd className="num">{s.poolRank === null ? "outside the pool" : poolPlace(s.poolRank, s.poolOf)}</dd>
        <dt className="text-ink-2">548 impact</dt>
        <dd className="num">{fixed(s.impact, 1)} pts a game</dd>
        {s.end2025_26 ? (
          <>
            <dt className="text-ink-2">end of 2025-26</dt>
            <dd className="num">{signed(s.end2025_26.score, 1)}</dd>
          </>
        ) : null}
      </dl>
      <div className="max-w-[64ch] text-13 leading-5 text-ink-2">
        <p>{SCORE_LABEL}</p>
        <p className="mt-1">{IMPACT_LABEL}</p>
        {s.end2025_26 ? <p className="mt-1">End of 2025-26: {s.end2025_26.label}.</p> : null}
        <p className="mt-1">Here the 548 score is one input among several (in Impact&apos;s box-score and plus-minus families), not the ranking.</p>
      </div>
    </div>
  );
}

function rowCells(row: WorkingRow) {
  return (
    <>
      <td className="nm">{row.weight > 0 ? row.weight.toFixed(2) : "–"}</td>
      <td className="nm">{row.kind === "points" ? "–" : fixed(row.value, 2)}</td>
      <td className="nm">{row.kind === "points" ? "–" : fixed(row.poolScore, 2)}</td>
      <td className="nm font-semibold">{row.missing ? "–" : fixed(row.points, 2)}</td>
    </>
  );
}

function WorkingTable({ group, card }: { group: WorkingGroup; card: Card }) {
  return (
    <TableScroll label={`${card.name}: ${group.label} components`}>
      <table className="tb tb-tight t20-working t20-wrap min-w-[21rem]">
        <caption className="sr-only">
          {group.label}: each component&apos;s weight, his value, his pool score and his points.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="w-[55%]">
              {group.label}
            </th>
            <th scope="col" className="nm">Weight</th>
            <th scope="col" className="nm">Value</th>
            <th scope="col" className="nm">Pool score</th>
            <th scope="col" className="nm">Points</th>
          </tr>
        </thead>
        <tbody>
          {group.families
            ? group.families.map((family) => [
                <tr key={family.id} className="t20-family">
                  <th scope="rowgroup" className="text-left font-semibold">
                    {family.label} <span className="font-normal text-ink-2">· {family.metrics} metrics · {card.familyRanks[family.id] === null ? "no pool rank" : poolPlace(card.familyRanks[family.id], card.poolSize)}</span>
                  </th>
                  <td className="nm">{family.weight.toFixed(2)}</td>
                  <td className="nm" />
                  <td className="nm">{fixed(family.z, 2)}</td>
                  <td className="nm font-semibold">{fixed(family.points, 2)}</td>
                </tr>,
                ...family.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className="pl-4 text-left font-normal text-ink-2">
                      {row.label}
                      {row.missing ? " (no value)" : ""}
                    </th>
                    {rowCells(row)}
                  </tr>
                )),
              ])
            : group.rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="text-left font-normal text-ink-2">
                    {row.label}
                    {row.missing && row.kind !== "points" ? " (no value)" : ""}
                    {row.kind === "points" && row.missing ? " (not graded: 0 points)" : ""}
                  </th>
                  {rowCells(row)}
                </tr>
              ))}
          <tr>
            <th scope="row" className="text-left font-semibold">
              {group.label} points
            </th>
            <td className="nm" colSpan={3}>
              {group.points !== group.pointsBeforeLoad ? `${group.pointsBeforeLoad.toFixed(2)} × L ${card.load.factor.toFixed(3)} =` : ""}
            </td>
            <td className="nm font-bold">{group.points.toFixed(2)}</td>
          </tr>
        </tbody>
      </table>
    </TableScroll>
  );
}

const TRAITS = [
  ["scalability", "Scalability next to other stars"],
  ["playoff", "Playoff translatability"],
  ["defense", "Defensive versatility"],
] as const;

function Working({ card, c }: { card: Card; c: number }) {
  const panel = card.panel;
  return (
    <details className="t20-details mt-6 border-t border-line">
      <summary className="t20-summary">Show the working</summary>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 pb-2 pt-4">
        <p className="max-w-[68ch] text-14 leading-6 text-ink-2">
          Points = c × weight × pool score (c = {c}), summed in each pillar; Impact metrics share their family&apos;s weight. Value is
          after recency weighting, the age curve and shrinkage where they apply; the pool score is a z-score against the 240-player pool,
          or the anchored score for playoff resume, awards and media. Component points are before the load factor.
        </p>
        {card.working.map((group) => (
          <WorkingTable key={group.pillar} group={group} card={card} />
        ))}

        <div>
          <h4 className="t20-h4">Playoff runs</h4>
          {card.playoffRuns.length ? (
            <TableScroll label={`${card.name}: playoff runs`}>
              <table className="tb tb-tight t20-wrap min-w-[21rem] max-w-[48rem]">
                <thead>
                  <tr>
                    <th scope="col">Playoffs</th>
                    <th scope="col" className="nm">Regular BPM</th>
                    <th scope="col" className="nm">Expected playoff BPM</th>
                    <th scope="col" className="nm">Actual</th>
                    <th scope="col" className="nm">Minutes</th>
                    <th scope="col" className="nm">Lift</th>
                  </tr>
                </thead>
                <tbody>
                  {card.playoffRuns.map((run) => (
                    <tr key={run.season}>
                      <th scope="row" className="num text-left font-normal">{run.season}</th>
                      <td className="nm">{fixed(run.regularBpm, 1)}</td>
                      <td className="nm">{fixed(run.expected, 2)}</td>
                      <td className="nm">{fixed(run.actual, 1)}</td>
                      <td className="nm">{run.minutes}</td>
                      <td className="nm font-semibold">{signed(run.lift, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          ) : (
            <p className="notice-quiet">No playoff minutes in 2024, 2025 or 2026: his playoff lift is neutral.</p>
          )}
          {card.series.length ? (
            <ul className="mt-3 grid gap-1 text-14 text-ink-2">
              {card.series.map((series) => (
                <li key={`${series.season}-${series.round}-${series.opponent}`}>
                  <span className="num">{series.season}</span> {series.team}, {series.round.toLowerCase()} against {series.opponent}:{" "}
                  <span className="font-semibold text-ink">
                    {series.won === null ? "unknown" : series.won ? "won" : "lost"} {series.result.replace("-", "–")}
                  </span>
                  {series.played ? `, ${series.minutes ?? 0} minutes` : ", did not play"}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
          <div>
            <h4 className="t20-h4">Awards voting shares</h4>
            {card.awards.length ? (
              <TableScroll label={`${card.name}: awards voting`}>
              <table className="tb tb-tight min-w-[22rem]">
                <thead>
                  <tr>
                    <th scope="col">Season</th>
                    <th scope="col" className="nm">All-NBA</th>
                    <th scope="col" className="nm">MVP</th>
                    <th scope="col" className="nm">DPOY</th>
                    <th scope="col" className="nm">All-Def.</th>
                    <th scope="col" className="nm">Games</th>
                  </tr>
                </thead>
                <tbody>
                  {card.awards.map((row) => (
                    <tr key={row.season}>
                      <th scope="row" className="num text-left font-normal">{row.season}</th>
                      <td className="nm">{row.allNba.toFixed(3)}</td>
                      <td className="nm">{row.mvp.toFixed(3)}</td>
                      <td className="nm">{row.dpoy.toFixed(3)}</td>
                      <td className="nm">{row.allDefense.toFixed(3)}</td>
                      <td className="nm">{row.games}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </TableScroll>
            ) : (
              <p className="notice-quiet">No awards rows for 2024-25 or 2025-26.</p>
            )}
            <p className="mt-2 text-13 text-ink-2">Only All-NBA (0.6) and MVP (0.4) count toward the score; DPOY and All-Defensive are shown for context.</p>
          </div>
          <div>
            <h4 className="t20-h4">Preseason media ranks</h4>
            <table className="tb tb-tight">
              <tbody>
                {card.media.ranks.map((row) => (
                  <tr key={row.list}>
                    <th scope="row" className="text-left font-normal text-ink-2">{row.outlet}</th>
                    <td className="nm">{row.rank ?? "unranked"}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row" className="text-left font-semibold">Mean rank, consensus place</th>
                  <td className="nm font-semibold">
                    {fixed(card.media.mean, 1)} · {card.media.consensusRank === null ? "–" : ordinal(card.media.consensusRank)}
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="mt-2 text-13 text-ink-2">
              Mean over the {card.media.lists} lists that rank him; the consensus place is his order by that mean among every player on at
              least three lists.
            </p>
          </div>
        </div>

        <div>
          <h4 className="t20-h4">Trait panel</h4>
          {panel ? (
            <>
              <TableScroll label={`${card.name}: trait grades`}>
              <table className="tb tb-tight min-w-[24rem] max-w-[40rem]">
                <thead>
                  <tr>
                    <th scope="col">Trait (0 to 10)</th>
                    {panel.graders.map((grader) => (
                      <th key={grader.grader} scope="col" className="nm">
                        {grader.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {TRAITS.map(([key, label]) => (
                    <tr key={key}>
                      <th scope="row" className="text-left font-normal text-ink-2">
                        {label}
                        {panel.differ.includes(key) ? <span className="ml-1.5 font-semibold text-ink">◆ differ by 2 or more</span> : null}
                      </th>
                      {panel.graders.map((grader) => (
                        <td key={grader.grader} className="nm">
                          {fixed(grader.grades[key], 1)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <th scope="row" className="text-left font-semibold">Panel points</th>
                    <td className="nm font-bold" colSpan={panel.graders.length}>
                      {signed(panel.points, 2)}
                    </td>
                  </tr>
                </tbody>
              </table>
              </TableScroll>
              <div className="mt-3 grid gap-3 text-13 leading-5 text-ink-2 lg:grid-cols-2">
                {panel.graders.map((grader) => (
                  <div key={grader.grader}>
                    <p className="font-semibold text-ink">{grader.label}&apos;s notes</p>
                    {TRAITS.some(([key]) => grader.notes[key]) ? (
                      <ul className="mt-1 grid gap-1">
                        {TRAITS.filter(([key]) => grader.notes[key]).map(([key, label]) => (
                          <li key={key}>
                            <span className="text-ink">{label}:</span> {grader.notes[key]}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1">No notes (notes were required only for grades of 8 or more and 3 or less).</p>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="notice-quiet">Not graded: 0 panel points.</p>
          )}
        </div>

        <div>
          <h4 className="t20-h4">Availability, load and status</h4>
          <dl className="grid max-w-[44rem] grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 text-14">
            <dt className="text-ink-2">Availability share A</dt>
            <dd className="num">{fixed(card.availability.share, 3)}</dd>
            <dt className="text-ink-2">Factor 0.75 + 0.25 A</dt>
            <dd className="num">{fixed(card.availability.factor, 4)}, costing {card.availability.cost.toFixed(2)} points</dd>
            <dt className="text-ink-2">Out long</dt>
            <dd>{card.availability.outLong ? `yes: × 0.95 on the part above 50, costing ${card.availability.outLongCost.toFixed(2)} points` : "no"}</dd>
            <dt className="text-ink-2">Minutes per game played (m)</dt>
            <dd className="num">{fixed(card.load.minutesPerGame, 2)}</dd>
            <dt className="text-ink-2">Load factor L = min(1, m / 30)</dt>
            <dd className="num">{card.load.factor.toFixed(3)}</dd>
            <dt className="text-ink-2">Status</dt>
            <dd>{card.status ? card.status.detail : "Not out"}</dd>
          </dl>
        </div>
      </div>
    </details>
  );
}

export function PlayerCard({ card, c }: { card: Card; c: number }) {
  const words = card.commentary;
  const meta = [card.position, card.age !== null ? `${card.age} years` : null, card.height].filter(Boolean).join(" · ");
  return (
    <article id={`rank-${card.rank}`} aria-labelledby={`name-${card.athleteId}`} className="t20-card scroll-mt-[calc(var(--mast)+8px)] border-t-2 border-ink pt-5">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-4 md:grid-cols-[13rem_minmax(0,1fr)] lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="flex items-start gap-4 md:flex-col md:gap-3">
          <p className="t20-rank figure num" aria-label={`Rank ${card.rank}`}>
            {card.rank}
          </p>
          <Headshot src={card.headshot} name={card.name} initials={card.initials} width={208} eager={card.rank <= 3} className="t20-card-photo" />
        </div>
        <div className="min-w-0">
          <h3 id={`name-${card.athleteId}`} className="headline text-26 sm:text-32">
            <SiteLink href={`/players/${card.athleteId}`} className="players-name">
              {card.name}
            </SiteLink>
          </h3>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-14 text-ink-2">
            <TeamLink teamId={card.teamId} form="full" logo={20} className="font-semibold text-ink" />
            {card.record ? <span className="num">({formatRecord(card.record.wins, card.record.losses)})</span> : null}
            {meta ? <span>· {meta}</span> : null}
            {card.status ? (
              <span className="flex items-center gap-2">
                <StatusTag tone={card.status.kind === "out-long" ? "bad" : "warn"} title={card.status.detail}>
                  {card.status.label}
                </StatusTag>
                <span className="text-13">{card.status.kind === "out-long" ? card.status.detail : card.status.detail.replace(/^Out /, "")}</span>
              </span>
            ) : null}
          </p>

          <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
            <div>
              <p className="flex items-baseline gap-3">
                <span className="figure num text-46 sm:text-56">{card.score.toFixed(1)}</span>
                <span className="text-13 text-ink-2">
                  548 Top 20 score
                  <br />
                  50 is an average rotation player
                </span>
              </p>
              {words ? (
                <>
                  <p className="mt-5 text-17 font-bold leading-6 text-ink">{words.kicker}</p>
                  <p className="mt-2 max-w-[62ch] text-15 leading-[1.6] text-ink">{words.body}</p>
                </>
              ) : null}
            </div>
            <section aria-label={`${card.name}: the score explained`} className="border-t border-line pt-3 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
              <h4 className="t20-h4">The score explained</h4>
              <Arithmetic card={card} />
              <Meters card={card} />
              {words ? <p className="mt-4 text-14 leading-6 text-ink">{words.why}</p> : null}
              {!card.inPool ? <p className="mt-2 text-13 text-ink-2">Outside the 240-player reference pool: scored on the same scale, with no pool rank.</p> : null}
            </section>
          </div>

          <div className="mt-7">
            <h4 className="t20-h4">Last three regular seasons</h4>
            <SeasonTable card={card} />
            <p className="mt-2 text-12 text-ink-2">
              Per game. EPM: season to date for 2026-27, the season-end expected value before. 548 box and on-court are the 548 score&apos;s parts
              for that season, where the data carries them.
            </p>
          </div>
          <div className="mt-6">
            <h4 className="t20-h4">548 score <span className="font-normal text-ink-2">· experimental</span></h4>
            <Score548 card={card} />
          </div>
          <Working card={card} c={c} />
        </div>
      </div>
    </article>
  );
}
