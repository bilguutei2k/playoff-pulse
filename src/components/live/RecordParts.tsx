import { SiteLink } from "@/components/layout/SiteLink";
import { TableScroll } from "@/components/layout/TableScroll";
import { BarTrack } from "@/components/ui/BarTrack";
import { Note } from "@/components/ui/Note";
import { POLICY_REVISIONS } from "@/lib/season/policy-revisions";
import type { PolicyRevisionRecord } from "@/lib/season/types";
import { formatShortDay } from "@/lib/utils/dates";
import {
  CALIBRATION_MIN_GAMES,
  MARKET_COMPARISON_MIN_GAMES,
  SMALL_SAMPLE_GAMES,
  SMALL_SAMPLE_LABEL,
  type CalibrationBin,
  type VersionMarket,
} from "@/lib/view/record";
import { measureRows, scoredCount, versionRole, versionRows, type RecordEntry } from "@/lib/view/record-measures";

/** The way to 500 scored games, with what opens on the way: calibration at 100, the market comparison at 500. */
export function Progress({ scored }: { scored: number }) {
  const calibration = scored >= CALIBRATION_MIN_GAMES;
  const market = scored >= MARKET_COMPARISON_MIN_GAMES;
  const mark = { left: `${(100 * CALIBRATION_MIN_GAMES) / SMALL_SAMPLE_GAMES}%` };
  return (
    <>
      <div className="re-progress" aria-hidden>
        <i style={{ width: `${Math.min(100, (100 * scored) / SMALL_SAMPLE_GAMES)}%` }} />
        <u style={mark} />
      </div>
      <ul className="re-marks">
        <li style={mark}>
          <b>{CALIBRATION_MIN_GAMES}</b>
          <span className="sr-only"> games: </span>
          {calibration ? <a href="#calibration">Calibration open</a> : "Calibration opens"}
        </li>
        <li>
          <b>{SMALL_SAMPLE_GAMES}</b>
          <span className="sr-only"> games: </span>
          {market ? <a href="#market">Market comparison open</a> : "Market comparison opens"}
        </li>
      </ul>
    </>
  );
}

/** The versions side by side, each on its own games: plain numbers, no difference and no order by score. */
export function VersionsTable({ entries }: { entries: readonly RecordEntry[] }) {
  return (
    <table className="v-table re-versions" aria-label="Each version's own record">
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Measure</span>
          </th>
          {entries.map((entry) => (
            <th key={entry.version} scope="col" title={entry.version}>
              <b>{entry.short}</b>
              {entry.published ? (entry.since ? `since ${formatShortDay(entry.since)}` : "published") : versionRole(entry)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {versionRows(entries).map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            {row.values.map((value, index) => (
              <td key={entries[index].version}>{value}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Every measure of every version, each with what it means. */
export function MeasuresTable({ entries }: { entries: readonly RecordEntry[] }) {
  return (
    <table className="v-table re-measures">
      <caption className="sr-only">Each version&apos;s record: counts, Brier score, log loss and accuracy.</caption>
      <thead>
        <tr>
          <th scope="col" className="v-left">Measure</th>
          {entries.map((entry) => (
            <th key={entry.version} scope="col" title={entry.version}>
              <b>{entry.short}</b> {versionRole(entry)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {measureRows(entries).map((row) => (
          <tr key={row.label}>
            <th scope="row">
              {row.label}
              <span>{row.note}</span>
            </th>
            {row.values.map((value, index) => (
              <td key={entries[index].version}>{value ?? <span className="v-gray">None yet</span>}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const utc = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;

/** v2's one record split by the policy revision in force: descriptive, never a comparison of policies. */
export function RevisionsTable({ entry, revisions }: { entry: RecordEntry; revisions: readonly PolicyRevisionRecord[] }) {
  return (
    <TableScroll label="Policy revisions">
      <table className="v-table re-revisions">
        <caption className="sr-only">
          {entry.version}&apos;s record by policy revision: when each took effect, its seal rows, the games filed under it,
          how many are scored and their Brier score.
        </caption>
        <thead>
          <tr>
            <th scope="col" className="v-left">Revision</th>
            <th scope="col" className="v-left">In force from</th>
            <th scope="col">Seals</th>
            <th scope="col">Games</th>
            <th scope="col">Scored</th>
            <th scope="col">Brier</th>
          </tr>
        </thead>
        <tbody>
          {revisions.map((row) => {
            const policy = POLICY_REVISIONS.find((item) => item.revision === row.revision);
            return (
              <tr key={row.revision}>
                <th scope="row">
                  Revision {row.revision}
                  <span>{policy?.description}</span>
                </th>
                <td className="v-left">{policy ? utc(policy.effectiveAt) : "–"}</td>
                <td>{row.sealRows}</td>
                <td>{row.sealed}</td>
                <td>{row.scored}</td>
                <td>{row.brier === null ? "–" : row.brier.toFixed(3)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TableScroll>
  );
}

/** A square on fewer games than this is hollow: hollow is what is not certain. */
const THIN_BIN = 10;
const share = (value: number) => `${Math.round(value * 100)}%`;
const binRange = (bin: CalibrationBin) => `${Math.round(bin.from * 100)} to ${Math.round(bin.to * 100)}%`;

function CalibrationSquare({ children, label }: { children?: React.ReactNode; label?: string }) {
  return (
    <div className="re-cal-plot">
      <div role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
        <svg viewBox="0 0 100 100">
          {[0, 25, 50, 75, 100].map((tick) => (
            <path key={tick} d={`M0 ${tick}H100M${tick} 0V100`} className="re-cal-grid" />
          ))}
          <path d="M0 100L100 0" className="re-cal-line" />
          {children}
        </svg>
        {[0, 25, 50, 75, 100].map((tick) => (
          <span key={`y${tick}`} className="re-cal-y" style={{ top: `${100 - tick}%` }}>
            {tick}%
          </span>
        ))}
        {[0, 25, 50, 75, 100].map((tick) => (
          <span key={`x${tick}`} className="re-cal-x" style={{ left: `${tick}%` }}>
            {tick}%
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * Calibration: do the percentages hold? Ten steps of the home side's sealed chance against how
 * often the home side won: squares on the dashed line held exactly. It opens at 100 scored
 * games (docs/claims-ledger.md); until then the empty square stands with the count. The table
 * beside the picture says the same in numbers.
 */
export function Calibration({ bins, scored, short }: { bins: readonly CalibrationBin[]; scored: number; short: string }) {
  if (scored < CALIBRATION_MIN_GAMES) {
    return (
      <div className="re-cal-box">
        <div className="re-cal re-cal-soon">
          <CalibrationSquare />
          <div className="re-cal-text">
            <p>
              <b>Opens at {CALIBRATION_MIN_GAMES} games.</b> {scored} of {short}&apos;s {scored === 1 ? "is" : "are"} scored so far.
            </p>
            <p>
              Each square will be a tenth of the forecast range. On the dashed line, home teams won exactly as often as their
              sealed chance said.
            </p>
            <Overconfident />
          </div>
        </div>
      </div>
    );
  }
  const most = Math.max(...bins.map((bin) => bin.count));
  const thin = bins.some((bin) => bin.count < THIN_BIN);
  return (
    <div className="re-cal-box">
      <div className="re-cal">
        <CalibrationSquare
          label={`Calibration: ${bins
            .map((bin) => `forecasts near ${share(bin.forecast)} came true ${share(bin.observed)} of the time (${bin.count} ${bin.count === 1 ? "game" : "games"})`)
            .join("; ")}.`}
        >
          {bins.map((bin) => {
            const half = 1.3 + 1.9 * Math.sqrt(bin.count / most);
            return (
              <rect
                key={bin.from}
                x={(100 * bin.forecast - half).toFixed(2)}
                y={(100 * (1 - bin.observed) - half).toFixed(2)}
                width={(2 * half).toFixed(2)}
                height={(2 * half).toFixed(2)}
                className={bin.count < THIN_BIN ? "re-cal-thin" : undefined}
              />
            );
          })}
        </CalibrationSquare>
        <table className="v-table re-cal-table">
          <caption className="sr-only">The home side&apos;s sealed chance against how often it won, in ten steps.</caption>
          <thead>
            <tr>
              <th scope="col" className="v-left">Home chance</th>
              <th scope="col">Average</th>
              <th scope="col">Won</th>
              <th scope="col">Games</th>
            </tr>
          </thead>
          <tbody>
            {bins.map((bin) => (
              <tr key={bin.from}>
                <th scope="row">{binRange(bin)}</th>
                <td>{share(bin.forecast)}</td>
                <td>{share(bin.observed)}</td>
                <td>{bin.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Note>
        Each square is a tenth of the forecast range: across, the home side&apos;s average sealed chance; up, how often it won. On
        the dashed line the two agree. Larger squares hold more games
        {thin ? `; a hollow one holds fewer than ${THIN_BIN}` : ""}.
        {scored < SMALL_SAMPLE_GAMES ? ` ${SMALL_SAMPLE_LABEL(scored)}` : ""}
      </Note>
      <Overconfident />
    </div>
  );
}

function Overconfident() {
  return (
    <p className="v-note">
      In testing, game forecasts were mildly overconfident (calibration slope 0.875 for v2 on its test seasons).
    </p>
  );
}

/** A version's market numbers with its name as the page gives it: "v2" and "v2 reference". */
export type MarketEntry = VersionMarket & { short: string; label: string };

/**
 * The market beside each version, each opened at its own 500th scored game
 * (docs/claims-ledger.md): both Brier scores with their count once it is there, its progress
 * until then. The versions sealed at different times against different lines, so no
 * difference is printed and nothing sets one version against another.
 */
export function MarketByVersion({ entries }: { entries: MarketEntry[] }) {
  const open = entries.some((entry) => entry.comparison !== null);
  return (
    <>
      <p className="re-market-lead">
        {open ? "Brier score, lower is better" : `Opens for each version at its ${MARKET_COMPARISON_MIN_GAMES}th game`}
      </p>
      <ul className="re-market">
        {entries.map((entry) => (
          <li key={entry.version}>
            {entry.comparison ? (
              <>
                <p title={entry.version}>
                  <b>{entry.label}</b>
                </p>
                <dl>
                  <div>
                    <dt>{entry.short} Brier</dt>
                    <dd>{entry.comparison.model.toFixed(3)}</dd>
                  </div>
                  <div>
                    <dt>Market Brier</dt>
                    <dd>{entry.comparison.market.toFixed(3)}</dd>
                  </div>
                </dl>
                <p className="v-gray v-small">
                  On {entry.comparison.games} of its {entry.scored} scored games, those with a stored line.
                </p>
              </>
            ) : (
              <p className="re-market-row">
                <span title={entry.version}>{entry.label}</span>{" "}
                <BarTrack percent={(100 * entry.scored) / MARKET_COMPARISON_MIN_GAMES} height={8} />
                <span className="v-gray v-num">
                  {entry.scored < MARKET_COMPARISON_MIN_GAMES
                    ? `${entry.scored} of ${MARKET_COMPARISON_MIN_GAMES} games`
                    : "No stored line"}
                </span>
              </p>
            )}
          </li>
        ))}
      </ul>
      <Note>
        {open
          ? `Each version stands beside the lines stored on its own scored seals, so this is not a comparison between versions. Any still counting opens at its ${MARKET_COMPARISON_MIN_GAMES}th game. The market is a reference, never a model input.`
          : "Before then the claims ledger allows no statement about a version against the market. The market's number stands on finished games as a reference."}
      </Note>
    </>
  );
}

/** "77 of 500 games", or "512 games scored" once the sample is no longer small. */
export const progressTitle = (entry: RecordEntry) => {
  const scored = scoredCount(entry);
  return scored < SMALL_SAMPLE_GAMES ? `${scored} of ${SMALL_SAMPLE_GAMES} games` : `${scored} games scored`;
};

/** What the first column of a version's name leads to: its own view of this page. */
export function VersionLinks({ entries, href }: { entries: readonly RecordEntry[]; href: (entry: RecordEntry) => string }) {
  return (
    <>
      {entries.map((entry, index) => (
        <span key={entry.version}>
          {index > 0 ? (index === entries.length - 1 ? " and " : ", ") : ""}
          <SiteLink href={href(entry)} scroll={false}>
            {entry.short}
          </SiteLink>
        </span>
      ))}
    </>
  );
}
