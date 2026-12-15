import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { TableScroll } from "@/components/layout/TableScroll";
import {
  CalibrationChart,
  CalibrationPlaceholder,
  MissedSeals,
  ScoredSeals,
  Waffle,
} from "@/components/live/RecordParts";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { Ticker } from "@/components/live/Ticker";
import { getLiveState, getSeasonLedger, getShadowV2a, getShadowV2m, getShadowV4, getShadowV5 } from "@/lib/live-data/published";
import { V4_FIRST_ET_DATE } from "@/lib/season/params-v4";
import { V5_FIRST_ET_DATE } from "@/lib/season/params-v5-live";
import { POLICY_REVISIONS, currentPolicyRevision, modelPolicyLabel } from "@/lib/season/policy-revisions";
import type { RecordSummary } from "@/lib/season/types";
import { formatShortDay } from "@/lib/utils/dates";
import {
  CALIBRATION_MIN_GAMES,
  MARKET_COMPARISON_MIN_GAMES,
  SMALL_SAMPLE_GAMES,
  SMALL_SAMPLE_LABEL,
  calibrationBins,
  marketComparison,
  versionLedger,
  withMarketLine,
  withRecordSplit,
} from "@/lib/view/record";
import {
  favoriteSummary,
  firstSealEtDate,
  firstScoredDate,
  hasInjuryTerm,
  sameScoredGames,
  versionShort,
} from "@/lib/view/record-page";
import { RECORD_CSV_COLUMNS } from "@/lib/view/record-csv";
import { shadowV4Lines, type ShadowV4Lines } from "@/lib/view/shadow-v4";
import { shadowV5Lines, type ShadowV5Lines } from "@/lib/view/shadow-v5";
import { v2cRecordLines, type V2cLines } from "@/lib/view/v2c-record";
import { shadowV2mLines, stageBLines, type ShadowV2mLines, type StageBLines } from "@/lib/view/shadow-v2m";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_PUBLISH_ET_DATE, referenceVersionsOf } from "@/lib/season/params-v2m-publish";
import { shadowV2aLines, type ShadowV2aLines } from "@/lib/view/shadow-v2a";

export const metadata: Metadata = {
  title: "Track record",
  description:
    "548's public record, per model version: forecasts sealed before tip, scored after the final, with Brier score, log loss, accuracy and every missed seal.",
  alternates: { canonical: "/record" },
};

const LEDGER_URL = "https://github.com/bilguutei2k/playoff-pulse/tree/live-data/data/live/ledger";

const LIST_LIMIT = 100;

const fixed = (value: number | null, digits: number) => (value === null ? null : value.toFixed(digits));
/** A Brier score with the number of games behind it; null before a state has the split. */
const withCount = (value: number | null | undefined, count: number | undefined) =>
  count === undefined ? null : `${value === null || value === undefined ? "–" : value.toFixed(3)} (n=${count})`;
const percent = (value: number | null) => (value === null ? null : `${Math.round(value * 100)}%`);

type Metric = { label: string; note: string; value: (record: RecordSummary) => string | null };

const METRICS: Metric[] = [
  { label: "Games sealed", note: "With at least one seal from this version", value: (r) => String(r.sealed) },
  { label: "Scored", note: "Sealed and final", value: (r) => String(r.scored) },
  { label: "Pending", note: "Sealed, waiting for a result", value: (r) => String(r.pending) },
  { label: "Missed", note: "Tipped before a seal; never backfilled", value: (r) => String(r.missed) },
  { label: "Incomplete inputs", note: "Sealed before an earlier result was in; still counted", value: (r) => String(r.incomplete) },
  { label: "No final seal", note: "Scored on the reissued seal, else the original morning seal", value: (r) => (r.noFinalSeal === null ? "Seals once" : String(r.noFinalSeal)) },
  { label: "Brier score", note: "Lower is better; an even 50% call scores 0.250", value: (r) => fixed(r.brier, 3) },
  { label: "Baseline Brier", note: "Always the prior home-win rate, same games", value: (r) => fixed(r.baselineBrier, 3) },
  { label: "Log loss", note: "Lower is better", value: (r) => fixed(r.logLoss, 3) },
  { label: "Accuracy", note: "The sealed favorite won", value: (r) => percent(r.accuracy) },
  {
    label: "Original morning seals' Brier",
    note: "Morning seals as first issued, on the scored games that have one",
    value: (r) => (r.noFinalSeal === null ? "Seals once" : withCount(r.originalMorningBrier, r.originalMorningCount)),
  },
  {
    label: "Reissued seals' Brier",
    note: "Only the scored games whose morning seal was reissued with a report",
    value: (r) => (r.noFinalSeal === null ? "Seals once" : withCount(r.reissuedBrier, r.reissuedCount)),
  },
  {
    label: "Latest pre-final seal's Brier",
    note: "The reissued seal when there is one, else the original morning seal",
    value: (r) => (r.noFinalSeal === null ? "Seals once" : withCount(r.latestPreFinalBrier, r.latestPreFinalCount)),
  },
  {
    label: "Reference Brier",
    note: "The other version's number stored on each seal, same games",
    value: (r) => (r.referenceModelVersion === null && r.noFinalSeal === null ? "Not stored" : fixed(r.referenceBrier, 3)),
  },
];

function Stat({ title, value, note, extra }: { title: string; value: string; note: string; extra?: string }) {
  return (
    <div>
      <p className="text-[16px] font-bold">{title}</p>
      <p className="figure mt-1 text-[34px] [font-variant-numeric:normal]">{value}</p>
      <p className="mt-2 text-[13px] text-ink-2">{note}</p>
      {extra ? <p className="mt-0.5 text-[13px] text-ink-2">{extra}</p> : null}
    </div>
  );
}

function SmallSample({ scored }: { scored: number }) {
  return <SmallSampleLine label={SMALL_SAMPLE_LABEL(scored)} />;
}

function SmallSampleLine({ label }: { label: string }) {
  const split = label.indexOf(":") + 1;
  return (
    <p className="mt-[18px]">
      <b>{label.slice(0, split)}</b> <span className="text-ink-2">{label.slice(split).trim()}</span>
    </p>
  );
}

/** v4 in testing, below the published records: plain numbers, no comparison drawn. */
function ShadowV4Section({ lines }: { lines: ShadowV4Lines }) {
  return (
    <section aria-labelledby="shadow-v4-title" className="mt-16 lg:mt-[72px]">
      <div className="sh">
        <h2 id="shadow-v4-title">{lines.heading}</h2>
        <span>Not the published forecast</span>
      </div>
      <p className="max-w-[68ch] text-[15px]">{lines.lead}</p>
      {lines.scored ? (
        <>
          <dl className="mt-6 grid max-w-[560px] grid-cols-3 gap-6">
            <div>
              <dt className="text-[13px] text-ink-2">Scored games</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.games}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-2">Brier score</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.brier}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-2">Log loss</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.logLoss}</dd>
            </div>
          </dl>
          {lines.scored.smallSample ? <SmallSampleLine label={lines.scored.smallSample} /> : null}
          {lines.sameGames ? (
            <div className="mt-8 max-w-[560px]">
              <h3 className="text-[16px] font-bold">The same {lines.sameGames.games} games</h3>
              <TableScroll label="The same games, by version" className="mt-2">
                <table className="tb">
                  <caption className="sr-only">
                    Brier score and log loss of v4, v2 and v1 on the games all three have scored, each on its own seal.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Version</th>
                      <th scope="col" className="nm">Brier</th>
                      <th scope="col" className="nm">Log loss</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.sameGames.rows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row" className="text-left">{row.label}</th>
                        <td className="nm num">{row.brier}</td>
                        <td className="nm num">{row.logLoss}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
              <p className="mt-3 text-[13px] text-ink-2">
                Each version on its own scored seal; lower is better for both measures. No version is claimed to beat
                another here.
              </p>
            </div>
          ) : null}
        </>
      ) : null}
      <p className="mt-4 max-w-[68ch] text-[13px] text-ink-2">
        v4 seals every game beside v2 and keeps its own record from its first seal. It changes no published
        number.{" "}
        <SiteLink className="pp-link" href="/how-it-works#roster-state">
          What v4 is
        </SiteLink>
        .
      </p>
    </section>
  );
}

/** v2c in testing, after v5's: computed from v2's sealed rows; running numbers, no comparison drawn. */
function V2cSection({ lines }: { lines: V2cLines }) {
  return (
    <section aria-labelledby="v2c-title" className="mt-16 lg:mt-[72px]">
      <div className="sh">
        <h2 id="v2c-title">{lines.heading}</h2>
        <span>Not the published forecast</span>
      </div>
      <p className="max-w-[68ch] text-[15px]">{lines.lead}</p>
      {lines.scored ? (
        <>
          <p className="mt-4 max-w-[68ch] text-[15px]">
            <b>{lines.scored.status}</b> <span className="text-ink-2">{lines.scored.progress}.</span>
          </p>
          <div className="mt-6 max-w-[560px]">
            <h3 className="text-[16px] font-bold">The same {lines.scored.games} games</h3>
            <TableScroll label="v2c and v2 on the same games" className="mt-2">
              <table className="tb">
                <caption className="sr-only">
                  Brier score and log loss of v2c and v2 on the counted games, v2c computed from v2&apos;s sealed forecast.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Version</th>
                    <th scope="col" className="nm">Brier</th>
                    <th scope="col" className="nm">Log loss</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.scored.rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row" className="text-left">{row.label}</th>
                      <td className="nm num">{row.brier}</td>
                      <td className="nm num">{row.logLoss}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <p className="mt-3 text-[13px] text-ink-2">
              Lower is better for both measures. No version is claimed to beat another here.
            </p>
          </div>
          {lines.scored.smallSample ? <SmallSampleLine label={lines.scored.smallSample} /> : null}
        </>
      ) : null}
      <p className="mt-4 max-w-[68ch] text-[13px] text-ink-2">{lines.what}</p>
    </section>
  );
}

/** v5 in testing, after v4's section: plain numbers, no comparison drawn. */
function ShadowV5Section({ lines }: { lines: ShadowV5Lines }) {
  return (
    <section aria-labelledby="shadow-v5-title" className="mt-16 lg:mt-[72px]">
      <div className="sh">
        <h2 id="shadow-v5-title">{lines.heading}</h2>
        <span>Not the published forecast</span>
      </div>
      <p className="max-w-[68ch] text-[15px]">{lines.lead}</p>
      {lines.scored ? (
        <>
          <dl className="mt-6 grid max-w-[560px] grid-cols-3 gap-6">
            <div>
              <dt className="text-[13px] text-ink-2">Scored games</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.games}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-2">Brier score</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.brier}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-2">Log loss</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.logLoss}</dd>
            </div>
          </dl>
          {lines.scored.smallSample ? <SmallSampleLine label={lines.scored.smallSample} /> : null}
          {lines.sameGames ? (
            <div className="mt-8 max-w-[560px]">
              <h3 className="text-[16px] font-bold">The same {lines.sameGames.games} games</h3>
              <TableScroll label="The same games for v5, by version" className="mt-2">
                <table className="tb">
                  <caption className="sr-only">
                    Brier score and log loss of v5, v4, v2 and v1 on the games all four have scored, each on its own seal.
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Version</th>
                      <th scope="col" className="nm">Brier</th>
                      <th scope="col" className="nm">Log loss</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lines.sameGames.rows.map((row) => (
                      <tr key={row.label}>
                        <th scope="row" className="text-left">{row.label}</th>
                        <td className="nm num">{row.brier}</td>
                        <td className="nm num">{row.logLoss}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
              <p className="mt-3 text-[13px] text-ink-2">
                Each version on its own scored seal; lower is better for both measures. No version is claimed to beat
                another here.
              </p>
            </div>
          ) : null}
        </>
      ) : null}
      <p className="mt-4 max-w-[68ch] text-[13px] text-ink-2">
        v5 is v4 with one more reading of each player: how his team did with him on the floor compared with when he
        sat. It seals every game beside v2 and v4 and keeps its own record from its first seal. It changes no
        published number.{" "}
        <SiteLink className="pp-link" href="/how-it-works#roster-state">
          What v5 is
        </SiteLink>
        .
      </p>
    </section>
  );
}

/** v2m's (and v2a's) Stage B: progress until the one reading is formed, then the reading in its registered words. */
function StageBBlock({ lines }: { lines: StageBLines }) {
  if (!lines.reading) return <p className="mt-2 max-w-[68ch] text-[13px] text-ink-2">{lines.progress}</p>;
  return (
    <div className="mt-6 max-w-[68ch]">
      <h3 className="text-[16px] font-bold">Stage B reading</h3>
      <p className="mt-2 text-[15px]">
        <b>{lines.reading.word}</b>
      </p>
      <p className="mt-2 text-[13px] text-ink-2">{lines.reading.statistic}</p>
      {lines.reading.shortSeason ? <p className="mt-2 text-[13px] text-ink-2">{lines.reading.shortSeason}</p> : null}
      <p className="mt-2 text-[13px] text-ink-2">{lines.reading.caveat}</p>
    </div>
  );
}

/**
 * Once v2m is published: its one registered reading against v2 (Stage B), progress until it is
 * formed. v2m's record itself leads the page.
 */
function PublishedStageBSection({ lines }: { lines: StageBLines }) {
  return (
    <section aria-labelledby="stage-b-title" className="mt-16 lg:mt-[72px]">
      <div className="sh">
        <h2 id="stage-b-title">Stage B: v2m against v2</h2>
        <span>One registered reading, at 500 games</span>
      </div>
      <p className="max-w-[68ch] text-[15px]">
        v2m&apos;s one registered check against v2, the model it replaced, on the same games, each on its own sealed
        forecast. It is formed once and never recomputed.
      </p>
      <StageBBlock lines={lines} />
      {lines.reading ? null : (
        <p className="mt-2 max-w-[68ch] text-[13px] text-ink-2">
          Until it is formed, no difference between the two is shown here.{" "}
          <SiteLink className="pp-link" href="/how-it-works#minutes">
            What changed in v2m
          </SiteLink>
          .
        </p>
      )}
    </section>
  );
}

/** v2m in testing, after v2c's section: its own running numbers only, no comparison drawn, no word. */
function ShadowV2mSection({ lines }: { lines: ShadowV2mLines }) {
  return (
    <section aria-labelledby="shadow-v2m-title" className="mt-16 lg:mt-[72px]">
      <div className="sh">
        <h2 id="shadow-v2m-title">{lines.heading}</h2>
        <span>Not the published forecast</span>
      </div>
      <p className="max-w-[68ch] text-[15px]">{lines.lead}</p>
      {lines.scored ? (
        <>
          <dl className="mt-6 grid max-w-[560px] grid-cols-3 gap-6">
            <div>
              <dt className="text-[13px] text-ink-2">Scored games</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.games}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-2">Brier score</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.brier}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-2">Log loss</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.logLoss}</dd>
            </div>
          </dl>
          {lines.scored.smallSample ? <SmallSampleLine label={lines.scored.smallSample} /> : null}
        </>
      ) : null}
      <p className="mt-4 max-w-[68ch] text-[13px] text-ink-2">{lines.notAReading}</p>
      {lines.stageB ? <StageBBlock lines={lines.stageB} /> : null}
      <p className="mt-2 max-w-[68ch] text-[13px] text-ink-2">
        v2m is v2 with a new rule for a player&apos;s expected minutes. It seals every game beside v2 and keeps its own
        record from its first seal. It changes no published number.{" "}
        <SiteLink className="pp-link" href="/how-it-works#minutes-in-testing">
          What v2m is
        </SiteLink>
        .
      </p>
    </section>
  );
}

/** v2a in testing, after v2m's section: its own running numbers and Stage B's progress against v2m, no word before the reading. */
function ShadowV2aSection({ lines }: { lines: ShadowV2aLines }) {
  return (
    <section aria-labelledby="shadow-v2a-title" className="mt-16 lg:mt-[72px]">
      <div className="sh">
        <h2 id="shadow-v2a-title">{lines.heading}</h2>
        <span>Not the published forecast</span>
      </div>
      <p className="max-w-[68ch] text-[15px]">{lines.lead}</p>
      {lines.scored ? (
        <>
          <dl className="mt-6 grid max-w-[560px] grid-cols-3 gap-6">
            <div>
              <dt className="text-[13px] text-ink-2">Scored games</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.games}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-2">Brier score</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.brier}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-ink-2">Log loss</dt>
              <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{lines.scored.logLoss}</dd>
            </div>
          </dl>
          {lines.scored.smallSample ? <SmallSampleLine label={lines.scored.smallSample} /> : null}
        </>
      ) : null}
      <p className="mt-4 max-w-[68ch] text-[13px] text-ink-2">{lines.notAReading}</p>
      {lines.stageB ? <StageBBlock lines={lines.stageB} /> : null}
      <p className="mt-2 max-w-[68ch] text-[13px] text-ink-2">
        v2a is v2m with one change: how likely a player listed questionable, probable or available is to sit out depends on
        his expected minutes. Out and doubtful are unchanged. It seals every game beside the published model and keeps its own
        record from its first seal. It changes no published number.
      </p>
    </section>
  );
}

export default async function RecordPage() {
  // The season's rows from the job's month files (no driver lists; this page needs none).
  const [liveState, ledger, shadow, shadowV5, shadowV2m] = await Promise.all([
    getLiveState(),
    getSeasonLedger(),
    getShadowV4(),
    getShadowV5(),
    getShadowV2m(),
  ]);
  const shadowV2a = await getShadowV2a();
  const shadowLines = shadowV4Lines(shadow, V4_FIRST_ET_DATE);
  const shadowV5LinesShown = shadowV5Lines(shadowV5, V5_FIRST_ET_DATE);
  const v2cLines = v2cRecordLines(ledger);
  // Once v2m is published (src/lib/season/params-v2m-publish.ts) it leads the page, v2 and v1
  // follow as references, and v2m's section is Stage B's alone.
  const v2mPublished = liveState.modelVersion === V2M_MODEL_VERSION;
  const shadowV2mLinesShown = v2mPublished ? null : shadowV2mLines(shadowV2m);
  const shadowV2aLinesShown = shadowV2aLines(shadowV2a);
  const stageBShown = v2mPublished && shadowV2m?.stageB ? stageBLines(shadowV2m.stageB) : null;
  const versions = [liveState.modelVersion, ...referenceVersionsOf(liveState)];
  const records = versions.map((version) => ({
    version,
    short: versionShort(version),
    published: version === liveState.modelVersion,
    injuries: hasInjuryTerm(ledger, version),
    record: liveState.records[version] ? withRecordSplit(liveState.records[version], ledger) : null,
    ledger: versionLedger(ledger, version),
  }));
  const headline = records[0];
  const references = records.slice(1);
  const reference = references[0] ?? null;
  const record = headline.record;
  const scored = headline.ledger.scored;
  const scoredCount = record?.scored ?? scored.length;
  const lined = withMarketLine(scored);
  const market = marketComparison(scored);
  const bins = calibrationBins(scored);
  const favorites = favoriteSummary(scored);
  const since = firstScoredDate(scored);
  // The headline's own first seal once v2m is published (its record restarts at zero); before,
  // the ledger's first seal, as ever.
  const headlineFirst = v2mPublished ? firstSealEtDate(ledger, headline.version) : null;
  const started = v2mPublished
    ? headlineFirst
      ? formatShortDay(headlineFirst)
      : null
    : liveState.ledgerStartedAt
      ? formatShortDay(liveState.ledgerStartedAt.slice(0, 10))
      : null;
  const smallSample = records.some((entry) => (entry.record?.scored ?? 0) < SMALL_SAMPLE_GAMES);
  const same = reference ? references.every((entry) => sameScoredGames(headline.ledger, entry.ledger)) : false;
  const revision = currentPolicyRevision(liveState.modelVersion, liveState.generatedAt);
  // v2's record by policy revision, whether v2 is published or a reference.
  const revised = records.find((entry) => entry.record?.policyRevisions) ?? null;
  const revisions = revised?.record?.policyRevisions ?? null;
  const utc = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;
  const columnLabel = (entry: (typeof records)[number]) =>
    `${entry.short} ${entry.published ? "published" : entry.injuries ? "reference" : "no injuries"}`;

  return (
    <>
      <Ticker />
      <PageStamp generatedAt={liveState.generatedAt} />
      <main className="pp-container pt-8 sm:pt-11">
        <h1 className="headline text-32 sm:text-46">Track record</h1>
        <p className="mb-9 mt-3 text-[17px] sm:mb-11 sm:text-[19px]">
          Sealed before tip. Scored after the final. Never backfilled.
        </p>

        <div className="grid items-start gap-x-14 gap-y-8 lg:grid-cols-[280px_minmax(0,1fr)]">
          <div>
            <span className="figure block text-[88px] sm:text-[110px]">{scoredCount}</span>
            <p className="mt-1 text-[18px]">of {SMALL_SAMPLE_GAMES} games scored</p>
            {smallSample ? <SmallSample scored={scoredCount} /> : null}
            {smallSample ? (
              <p className="mt-2 text-[13px] text-ink-2">
                The record began {started ?? "with the first seal"}; no version is claimed to beat another, or the
                baseline, before {SMALL_SAMPLE_GAMES} scored games.
              </p>
            ) : null}
          </div>
          <Waffle scored={scoredCount} pending={headline.ledger.pending.length} />
        </div>

        <div className="mt-14 grid gap-10 sm:mt-16 sm:grid-cols-3 sm:gap-12">
          <Stat
            title={`Brier score, ${headline.short}`}
            value={record?.brier === null || !record ? "–" : record.brier.toFixed(3)}
            note={
              record?.baselineBrier !== null && record
                ? `Lower is better. Baseline ${record.baselineBrier.toFixed(3)}`
                : "Lower is better. After the first final"
            }
          />
          <Stat
            title="Favorite won"
            value={favorites.decided === 0 ? "–" : `${favorites.won} of ${favorites.decided}`}
            note={favorites.decided === 0 ? "After the first final" : `548 expected ${favorites.expected.toFixed(1)}`}
          />
          <Stat
            title="Missed seals"
            value={String(record?.missed ?? headline.ledger.missed.length)}
            note={
              (record?.missed ?? headline.ledger.missed.length) === 0
                ? "Every game sealed before tip"
                : "Tipped before a seal; never backfilled"
            }
            extra={`${record && record.noFinalSeal !== null ? `No final seal ${record.noFinalSeal} · ` : ""}Incomplete inputs ${record?.incomplete ?? 0}`}
          />
        </div>

        <div className="grid items-start gap-x-[72px] lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-w-0 flex-col">
            <section aria-labelledby="scored-title" className="order-2 mt-16 lg:order-1 lg:mt-[72px]">
              <div className="sh">
                <h2 id="scored-title">Every scored seal</h2>
                <span>
                  {headline.short}
                  {since ? ` · since ${formatShortDay(since)}` : ""} · outline: favorite lost
                </span>
              </div>
              {scored.length === 0 ? (
                <p className="notice-quiet">No scored games yet. The first appear the morning after the first sealed games finish.</p>
              ) : (
                <>
                  <ScoredSeals
                    games={scored.slice(0, LIST_LIMIT)}
                    caption={`Every scored seal of ${headline.version}, most recent first: the sealed pick, the result and the Brier score. Lower is better.`}
                  />
                  <p className="mt-3 text-[13px] text-ink-2">
                    The scored seal is the final seal when one exists, else the reissued seal, else the original morning
                    seal.
                    {scored.length > LIST_LIMIT ? (
                      <>
                        {" "}
                        The latest {LIST_LIMIT} shown; every row is in the{" "}
                        <a className="pp-link" href={LEDGER_URL}>
                          ledger on GitHub
                        </a>
                        .
                      </>
                    ) : null}
                  </p>
                </>
              )}
              <h3 className="mt-6 text-[16px] font-bold">Missed seals</h3>
              <div className="mt-2">
                <MissedSeals missed={headline.ledger.missed} version={headline.version} />
              </div>
            </section>

            <section aria-labelledby="models-title" className="order-1 mt-16 lg:order-2 lg:mt-[72px]">
              <div className="sh">
                <h2 id="models-title">{records.length > 2 ? "Every model" : "Both models"}</h2>
                {reference ? (
                  <span>
                    {same
                      ? `The same ${scored.length} games, each version on its own seals`
                      : "Different games, not a head-to-head"}
                  </span>
                ) : null}
              </div>
              <TableScroll label={records.length > 2 ? "Every model" : "Both models"}>
                <table className="tb">
                  <caption className="sr-only">Each version&apos;s record: counts, Brier score, log loss and accuracy.</caption>
                  <thead>
                    <tr>
                      <th scope="col">Measure</th>
                      {records.map((entry) => (
                        <th key={entry.version} scope="col" className="nm" title={entry.version}>
                          {columnLabel(entry)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {METRICS.map((metric) => (
                      <tr key={metric.label}>
                        <th scope="row" className="whitespace-normal text-left">
                          <span className="block">{metric.label}</span>
                          <span className="block text-[12.5px] text-ink-2">{metric.note}</span>
                        </th>
                        {records.map((entry) => {
                          const value = entry.record ? metric.value(entry.record) : null;
                          return (
                            <td key={entry.version} className={`nm num align-top ${entry.published ? "font-bold" : ""}`}>
                              {value ?? <span className="text-[12.5px] font-normal text-ink-2">None yet</span>}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
              <p className="mt-3 text-[13px] text-ink-2">
                {records.map((entry, index) => (
                  <span key={entry.version}>
                    {index > 0 ? " " : ""}
                    <span className="num text-ink">{entry.short}</span> is{" "}
                    {entry.published ? modelPolicyLabel(entry.version, revision) : entry.version}
                    {entry.published
                      ? v2mPublished && V2M_PUBLISH_ET_DATE
                        ? `, the published model since ${formatShortDay(V2M_PUBLISH_ET_DATE)}`
                        : ", the published model"
                      : references.length > 1
                        ? ", a reference beside it"
                        : ", the reference beside it"}
                    {entry.injuries ? "." : ", without the injury term."}
                  </span>
                ))}{" "}
                Each version keeps its own record
                {revisions && revised ? `; ${revised.short}'s spans policy revisions 0 to ${POLICY_REVISIONS.at(-1)!.revision}, listed below` : ""}.
                {v2mPublished
                  ? ` ${headline.short}'s record starts at its first seal${started ? `, ${started}` : ""}; ${references.map((entry) => entry.short).join("'s and ")}'s continue unchanged.`
                  : null}
              </p>
              {references.map((entry) => (
                <details key={entry.version} className="group mt-8">
                  <summary className="cursor-pointer list-none text-[15px] font-bold">
                    <span aria-hidden className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>
                    {entry.short}&apos;s {entry.ledger.scored.length} scored seals and its missed seals
                  </summary>
                  <div className="mt-4">
                    {entry.ledger.scored.length === 0 ? (
                      <p className="notice-quiet">No scored games yet.</p>
                    ) : (
                      <ScoredSeals
                        games={entry.ledger.scored.slice(0, LIST_LIMIT)}
                        caption={`Every scored seal of ${entry.version}, most recent first.`}
                      />
                    )}
                    {entry.ledger.scored.length > LIST_LIMIT ? (
                      <p className="mt-2 text-[13px] text-ink-2">
                        The latest {LIST_LIMIT} shown. Every row is in the{" "}
                        <a className="pp-link" href={LEDGER_URL}>
                          ledger on GitHub
                        </a>
                        .
                      </p>
                    ) : null}
                    <h3 className="mt-6 text-[16px] font-bold">Missed seals</h3>
                    <div className="mt-2">
                      <MissedSeals missed={entry.ledger.missed} version={entry.version} />
                    </div>
                  </div>
                </details>
              ))}
            </section>

            {revisions ? (
              <section aria-labelledby="revisions-title" className="order-3 mt-16 lg:mt-[72px]">
                <div className="sh">
                  <h2 id="revisions-title">Policy revisions</h2>
                  <span>One {revised!.short} record · descriptive, not a comparison</span>
                </div>
                <TableScroll label="Policy revisions">
                  <table className="tb">
                    <caption className="sr-only">
                      {revised!.version}&apos;s record by policy revision: when each took effect, its seal rows, the games
                      filed under it, how many are scored and their Brier score.
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Revision</th>
                        <th scope="col">In force from</th>
                        <th scope="col" className="nm">Seals</th>
                        <th scope="col" className="nm">Games</th>
                        <th scope="col" className="nm">Scored</th>
                        <th scope="col" className="nm">Brier</th>
                      </tr>
                    </thead>
                    <tbody>
                      {revisions.map((row) => {
                        const policy = POLICY_REVISIONS.find((entry) => entry.revision === row.revision);
                        return (
                          <tr key={row.revision}>
                            <th scope="row" className="whitespace-normal text-left align-top">
                              <span className="block">Revision {row.revision}</span>
                              <span className="block text-[12.5px] text-ink-2">{policy?.description}</span>
                            </th>
                            <td className="num align-top text-[13px]">{policy ? utc(policy.effectiveAt) : "–"}</td>
                            <td className="nm num align-top">{row.sealRows}</td>
                            <td className="nm num align-top">{row.sealed}</td>
                            <td className="nm num align-top">{row.scored}</td>
                            <td className="nm num align-top">{fixed(row.brier, 3) ?? "–"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableScroll>
                <p className="mt-3 text-[13px] text-ink-2">
                  {revised!.short} keeps one version and one record; changes made after its registered test are labeled as
                  revisions, each in force from its pull request&apos;s merge. Seals counts every morning, reissued and final
                  seal issued under a revision. Each game is filed once, under the seal it is scored on (final, else
                  reissued, else original morning), so a game sealed in the morning under one revision and finally under
                  the next counts under the next. The revisions cover different games and dates and are not a comparison
                  of policies. The registered injury test covers revision 0&apos;s final-point endpoint only.{" "}
                  <SiteLink className="pp-link" href="/how-it-works#policy-revisions">
                    What each revision changed
                  </SiteLink>
                  .
                </p>
              </section>
            ) : null}
          </div>

          <aside aria-label="Calibration, the market and the ledger" className="mt-16 grid gap-12 lg:mt-[72px]">
            <section aria-labelledby="calibration-title">
              <h2 id="calibration-title" className="text-21 font-extrabold">Calibration</h2>
              {scored.length >= CALIBRATION_MIN_GAMES ? (
                <>
                  <p className="mt-1.5 text-ink-2">Do the percentages hold?</p>
                  <CalibrationChart bins={bins} />
                  <p className="mt-2 text-[13px] text-ink-2">
                    Each square is a tenth of the forecast range: where it sits against the dashed diagonal shows how often
                    home teams given that chance won. Larger squares hold more games.
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1.5 text-ink-2">Chart opens at {CALIBRATION_MIN_GAMES} games</p>
                  <CalibrationPlaceholder />
                  <p className="mt-2 text-[13px] text-ink-2">
                    {scored.length} scored so far. In testing, game forecasts were mildly overconfident (calibration slope
                    0.875 for v2 on its test seasons).
                  </p>
                </>
              )}
            </section>
            <section aria-labelledby="market-title">
              <h2 id="market-title" className="text-21 font-extrabold">548 vs. the market</h2>
              {market ? (
                <>
                  <dl className="mt-3 grid grid-cols-2 gap-4">
                    <div>
                      <dt className="text-[13px] text-ink-2">548 Brier</dt>
                      <dd className="figure mt-1 text-[28px] [font-variant-numeric:normal]">{market.model.toFixed(3)}</dd>
                    </div>
                    <div>
                      <dt className="text-[13px] text-ink-2">Market Brier</dt>
                      <dd className="figure mt-1 text-[28px] text-ink-2 [font-variant-numeric:normal]">{market.market.toFixed(3)}</dd>
                    </div>
                  </dl>
                  <p className="mt-3 text-[13px] text-ink-2">
                    On the {market.games} scored games with a stored line. The market is a reference, never a model input.
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-1.5 text-ink-2">Opens at {MARKET_COMPARISON_MIN_GAMES} games</p>
                  <p className="mt-2 text-[13px] text-ink-2">
                    Before then the claims ledger allows no statement about the model against the market. So far{" "}
                    {scored.length} scored {scored.length === 1 ? "game" : "games"}, {lined.length} with a stored line. The
                    market&apos;s number stays on every game page as a reference.
                  </p>
                </>
              )}
            </section>
            <section aria-labelledby="ledger-title">
              <h2 id="ledger-title" className="text-21 font-extrabold">The ledger</h2>
              <p className="mt-1.5 text-ink-2">Public and append-only</p>
              <p className="mt-2">
                <a href={LEDGER_URL} className="font-semibold hover:underline hover:underline-offset-4">
                  Open on GitHub
                </a>
              </p>
              <p className="mt-2 text-[13px] text-ink-2">
                Every seal is written before tip and never edited. Morning, reissued and final seals are separate rows,
                each with its true time and, since Nov 6, its policy revision. The times are the job&apos;s own clock and
                the git history; there is no independent receipt that a seal existed before tip.
              </p>
              <p className="mt-4">
                <SiteLink href="/record.csv" download className="font-semibold hover:underline hover:underline-offset-4">
                  Download the record (CSV)
                </SiteLink>
              </p>
              <p className="mt-2 text-[13px] text-ink-2">
                The games on this page, one row per game and version ({versions.map(versionShort).join(" and ")}), from the
                same files, so the totals match. Columns: {RECORD_CSV_COLUMNS.join(", ")}. et_date is the Eastern date, the
                other times are UTC; the seal is the scored one (final, else reissued, else morning); home_won is 1 or 0; status is scored, no final seal,
                pending or missed.
              </p>
            </section>
          </aside>
        </div>
        {shadowLines ? <ShadowV4Section lines={shadowLines} /> : null}
        {shadowV5LinesShown ? <ShadowV5Section lines={shadowV5LinesShown} /> : null}
        <V2cSection lines={v2cLines} />
        {shadowV2mLinesShown ? <ShadowV2mSection lines={shadowV2mLinesShown} /> : null}
        {stageBShown ? <PublishedStageBSection lines={stageBShown} /> : null}
        {shadowV2aLinesShown ? <ShadowV2aSection lines={shadowV2aLinesShown} /> : null}
      </main>
    </>
  );
}
