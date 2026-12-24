import Image from "next/image";
import { SiteLink } from "@/components/layout/SiteLink";
import { TableScroll } from "@/components/layout/TableScroll";
import { TeamLink } from "@/components/live/TeamLink";
import { BarTrack } from "@/components/ui/BarTrack";
import { OpenRow } from "@/components/ui/OpenRow";
import { PILLAR_KEYS, PILLAR_NAMES, type Card, type WorkingGroup, type WorkingRow } from "@/lib/rankings/page-data";
import { formatRecord } from "@/lib/view/teams";
import { PILLAR_SHADES, fixed, ordinal, pct, poolPlace, signed, term } from "./format";

/** ESPN's headshots are 1040 × 760; the stored copies keep that shape. */
const RATIO = 760 / 1040;

/** A player's photograph at a fixed size, or a gray block with his initials when the file is missing. An empty name: it is printed beside it. */
export function Headshot({ src, name, initials, width, eager = false }: { src: string | null; name: string; initials: string; width: number; eager?: boolean }) {
  const height = Math.round(width * RATIO);
  if (!src) {
    return (
      <span {...(name ? { role: "img", "aria-label": name } : { "aria-hidden": true })} className="rk-photo rk-initials" style={{ width, fontSize: Math.round(width / 4.5) }}>
        {initials}
      </span>
    );
  }
  return <Image src={src} alt={name} width={width} height={height} unoptimized loading={eager ? "eager" : "lazy"} className="rk-photo" />;
}

/** The score's parts: each pillar's points against the best in the pool, in the grays the stacked bars use. */
function Meters({ card }: { card: Card }) {
  return (
    <dl className="rk-meters">
      {PILLAR_KEYS.map((key) => (
        <div key={key}>
          <dt>{PILLAR_NAMES[key]}</dt>
          <dd aria-hidden>
            <BarTrack percent={card.pillarShare[key] * 100} color={PILLAR_SHADES[key]} height={12} />
          </dd>
          <dd className="rk-meter-points">{fixed(card.arithmetic.pillars[key], 2)}</dd>
          <dd className="rk-meter-place">{card.pillarRanks[key] === null ? "outside the pool" : poolPlace(card.pillarRanks[key], card.poolSize)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Arithmetic({ card }: { card: Card }) {
  const a = card.arithmetic;
  return (
    <p className="rk-sum">
      {[String(a.base), ...PILLAR_KEYS.map((key) => term(a.pillars[key], PILLAR_NAMES[key]))].map((text) => (
        <span key={text}>
          <span>{text}</span>{" "}
        </span>
      ))}
      <b>= {a.score.toFixed(2)}</b>
    </p>
  );
}

const SEASON_COLUMNS = ["G", "Min", "Pts", "Reb", "Ast", "Stl", "Blk", "TS%", "3P%", "BPM", "EPM", "548 box", "548 on-court"];

function SeasonTable({ card }: { card: Card }) {
  return (
    <TableScroll label={`${card.name}: last three seasons`}>
      <table className="v-table rk-tight rk-seasons">
        <caption className="sr-only">{card.name}&apos;s regular seasons, per game.</caption>
        <thead>
          <tr>
            <th scope="col" className="v-left">
              Season
            </th>
            {SEASON_COLUMNS.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {card.seasons.map((row) => (
            <tr key={row.season}>
              <th scope="row">
                <b>{row.season}</b>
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
                <td key={SEASON_COLUMNS[index]}>{index === 2 ? <b>{value}</b> : value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

/** The anchor of the page's one note on the 548 score and 548 impact (above card 1). */
export const SCORE_NOTE_ID = "score-548-note";

/** The card's 548 values: five rows and a tag linking to the shared note. */
function Score548({ card, className }: { card: Card; className: string }) {
  const s = card.score548;
  return (
    <div className={className}>
      {/* No heading: beside the photograph it comes before the player's name. */}
      <p className="rk-h3">548 score</p>
      <p className="rk-experimental">
        <a href={`#${SCORE_NOTE_ID}`}>experimental, not validated per player</a>
      </p>
      <dl className="rk-548">
        <dt>Today</dt>
        <dd>
          <b>{signed(s.score, 1)}</b>
        </dd>
        <dt>Box / on the floor</dt>
        <dd>
          {signed(s.box, 1)} / {signed(s.onCourt, 1)}
        </dd>
        <dt>Place in the pool</dt>
        <dd>{s.poolRank === null ? "outside the pool" : poolPlace(s.poolRank, s.poolOf)}</dd>
        <dt>548 impact</dt>
        <dd>{fixed(s.impact, 1)} pts a game</dd>
        <dt>End of 2025-26</dt>
        <dd>{s.end2025_26 ? signed(s.end2025_26.score, 1) : "–"}</dd>
      </dl>
    </div>
  );
}

function rowCells(row: WorkingRow) {
  return (
    <>
      <td>{row.weight > 0 ? row.weight.toFixed(2) : "–"}</td>
      <td>{row.kind === "points" ? "–" : fixed(row.value, 2)}</td>
      <td>{row.kind === "points" ? "–" : fixed(row.poolScore, 2)}</td>
      <td className="rk-ink">{row.missing ? "–" : fixed(row.points, 2)}</td>
    </>
  );
}

function WorkingTable({ group, card }: { group: WorkingGroup; card: Card }) {
  return (
    <TableScroll label={`${card.name}: ${group.label} components`}>
      <table className="v-table rk-tight rk-wrap">
        <caption className="sr-only">
          {group.label}: each component&apos;s weight, his value, his pool score and his points.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="v-left rk-first">
              <b>{group.label}</b>
            </th>
            <th scope="col">Weight</th>
            <th scope="col">Value</th>
            <th scope="col">Pool score</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {group.families
            ? group.families.map((family) => [
                <tr key={family.id} className="rk-family">
                  <th scope="rowgroup">
                    <b>{family.label}</b>{" "}
                    <span className="v-gray">
                      · {family.metrics} metrics · {card.familyRanks[family.id] === null ? "no pool rank" : poolPlace(card.familyRanks[family.id], card.poolSize)}
                    </span>
                  </th>
                  <td>{family.weight.toFixed(2)}</td>
                  <td />
                  <td>{fixed(family.z, 2)}</td>
                  <td>
                    <b>{fixed(family.points, 2)}</b>
                  </td>
                </tr>,
                ...family.rows.map((row) => (
                  <tr key={row.id} className="rk-metric">
                    <th scope="row">
                      {row.label}
                      {row.missing ? " (no value)" : ""}
                    </th>
                    {rowCells(row)}
                  </tr>
                )),
              ])
            : group.rows.map((row) => (
                <tr key={row.id} className="rk-metric">
                  <th scope="row">
                    {row.label}
                    {row.missing ? " (no value)" : ""}
                  </th>
                  {rowCells(row)}
                </tr>
              ))}
          <tr className="rk-total">
            <th scope="row">
              <b>{group.label} points</b>
            </th>
            <td colSpan={3}>{group.points !== group.pointsBeforeLoad ? `${group.pointsBeforeLoad.toFixed(2)} × L ${card.load.factor.toFixed(3)} =` : ""}</td>
            <td>
              <b>{group.points.toFixed(2)}</b>
            </td>
          </tr>
        </tbody>
      </table>
    </TableScroll>
  );
}

function PlayoffRuns({ card }: { card: Card }) {
  return (
    <div>
      <h4>Playoff runs</h4>
      {card.playoffRuns.length ? (
        <TableScroll label={`${card.name}: playoff runs`}>
          <table className="v-table rk-tight rk-wrap">
            <thead>
              <tr>
                <th scope="col" className="v-left">
                  Playoffs
                </th>
                <th scope="col">Regular BPM</th>
                <th scope="col">Expected playoff BPM</th>
                <th scope="col">Actual</th>
                <th scope="col">Minutes</th>
                <th scope="col">Lift</th>
              </tr>
            </thead>
            <tbody>
              {card.playoffRuns.map((run) => (
                <tr key={run.season}>
                  <th scope="row">{run.season}</th>
                  <td>{fixed(run.regularBpm, 1)}</td>
                  <td>{fixed(run.expected, 2)}</td>
                  <td>{fixed(run.actual, 1)}</td>
                  <td>{run.minutes}</td>
                  <td>
                    <b>{signed(run.lift, 2)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      ) : (
        <p>No playoff minutes in 2024, 2025 or 2026: his playoff lift is neutral.</p>
      )}
      {card.series.length ? (
        <ul className="rk-series">
          {card.series.map((series) => (
            <li key={`${series.season}-${series.round}-${series.opponent}`}>
              {series.season} {series.team}, {series.round.toLowerCase()} against {series.opponent}:{" "}
              <b>
                {series.won === null ? "unknown" : series.won ? "won" : "lost"} {series.result.replace("-", "–")}
              </b>
              {series.played ? `, ${series.minutes ?? 0} minutes` : ", did not play"}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Awards({ card }: { card: Card }) {
  return (
    <div>
      <h4>Awards voting shares</h4>
      {card.awards.length ? (
        <TableScroll label={`${card.name}: awards voting`}>
          <table className="v-table rk-tight">
            <thead>
              <tr>
                <th scope="col" className="v-left">
                  Season
                </th>
                <th scope="col">All-NBA</th>
                <th scope="col">MVP</th>
                <th scope="col">DPOY</th>
                <th scope="col">All-Def.</th>
                <th scope="col">Games</th>
              </tr>
            </thead>
            <tbody>
              {card.awards.map((row) => (
                <tr key={row.season}>
                  <th scope="row">{row.season}</th>
                  <td>{row.allNba.toFixed(3)}</td>
                  <td>{row.mvp.toFixed(3)}</td>
                  <td>{row.dpoy.toFixed(3)}</td>
                  <td>{row.allDefense.toFixed(3)}</td>
                  <td>{row.games}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      ) : (
        <p>No awards rows for 2024-25 or 2025-26.</p>
      )}
      <p className="v-note">Only All-NBA (0.6) and MVP (0.4) count toward the score; DPOY and All-Defensive are shown for context.</p>
    </div>
  );
}

function Media({ card }: { card: Card }) {
  return (
    <div>
      <h4>Preseason media ranks</h4>
      <table className="v-table rk-tight rk-plain">
        <tbody>
          {card.media.ranks.map((row) => (
            <tr key={row.list} className="rk-metric">
              <th scope="row">{row.outlet}</th>
              <td>{row.rank ?? "unranked"}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">
              <b>Mean rank, consensus place</b>
            </th>
            <td>
              <b>
                {fixed(card.media.mean, 1)} · {card.media.consensusRank === null ? "–" : ordinal(card.media.consensusRank)}
              </b>
            </td>
          </tr>
        </tbody>
      </table>
      <p className="v-note">
        Mean over the {card.media.lists} lists that rank him; the consensus place is his order by that mean among every player on at least
        three lists.
      </p>
    </div>
  );
}

function LoadAndStatus({ card }: { card: Card }) {
  return (
    <div>
      <h4>Load and status</h4>
      <dl className="rk-548">
        <dt>Minutes per game played (m)</dt>
        <dd>{fixed(card.load.minutesPerGame, 2)}</dd>
        <dt>Load factor L = min(1, m / 30)</dt>
        <dd>{card.load.factor.toFixed(3)}</dd>
        <dt>Status</dt>
        <dd>{card.status ? `${card.status.detail}. Ranked at full health: an absence costs no points.` : "Not out"}</dd>
      </dl>
    </div>
  );
}

function Working({ card, c }: { card: Card; c: number }) {
  return (
    <OpenRow summary={<b>Show the working</b>}>
      <div className="rk-working">
        <p className="rk-working-lead">
          Points = c × weight × pool score (c = {c}), summed in each pillar; Impact metrics share their family&apos;s weight. Value is
          after recency weighting, the age curve and shrinkage where they apply; the pool score is a z-score against the 240-player pool,
          or the anchored score for playoff resume, awards and media. Component points are before the load factor.
        </p>
        <div className="rk-working-tables">
          {card.working.map((group) => (
            <WorkingTable key={group.pillar} group={group} card={card} />
          ))}
        </div>
        <div className="rk-working-pair">
          <PlayoffRuns card={card} />
          <Awards card={card} />
          <Media card={card} />
          <LoadAndStatus card={card} />
        </div>
      </div>
    </OpenRow>
  );
}

export function PlayerCard({ card, c }: { card: Card; c: number }) {
  const words = card.commentary;
  const meta = [card.position, card.age !== null ? `${card.age} years` : null, card.height].filter(Boolean).join(" · ");
  return (
    <article id={`rank-${card.rank}`} aria-labelledby={`name-${card.athleteId}`} className="rk-card">
      <div className="rk-card-side">
        <p className="rk-card-rank">
          <span className="sr-only">Rank </span>
          {card.rank}
        </p>
        <Headshot src={card.headshot} name={card.name} initials={card.initials} width={208} eager={card.rank <= 3} />
        <Score548 card={card} className="v-wide" />
      </div>
      <div className="rk-card-main">
        <h3 id={`name-${card.athleteId}`}>
          <SiteLink href={`/players/${card.athleteId}`}>{card.name}</SiteLink>
        </h3>
        <p className="rk-card-facts">
          <TeamLink teamId={card.teamId} form="full" logo={22} />
          {card.record ? <span>{formatRecord(card.record.wins, card.record.losses)}</span> : null}
          {meta ? <span>{meta}</span> : null}
          {card.status ? (
            <span>
              <b>{card.status.label}</b>
              {card.status.detail.replace(/^Out/, "")}
            </span>
          ) : null}
        </p>

        <div className="rk-card-body">
          <div className="rk-card-words">
            {words ? (
              <>
                <p className="rk-card-kicker">{words.kicker}</p>
                <p>{words.body}</p>
                <p className="v-gray">{words.why}</p>
              </>
            ) : null}
          </div>
          <section aria-label={`${card.name}: the score explained`}>
            <p className="rk-card-score">
              <b>{card.score.toFixed(1)}</b>
              <span>
                548 Top 20 score
                <br />
                50 is an average rotation player
              </span>
            </p>
            <Meters card={card} />
            <Arithmetic card={card} />
            {!card.inPool ? <p className="v-note">Outside the 240-player reference pool: scored on the same scale, with no pool rank.</p> : null}
          </section>
        </div>

        <h4>Last three regular seasons</h4>
        <SeasonTable card={card} />
        <p className="v-note">
          Per game. EPM: season to date for 2026-27, the season-end expected value before. 548 box and on-court are the 548 score&apos;s
          parts for that season, where the data carries them.
        </p>
        <Score548 card={card} className="v-narrow rk-548-below" />
        <Working card={card} c={c} />
      </div>
    </article>
  );
}
