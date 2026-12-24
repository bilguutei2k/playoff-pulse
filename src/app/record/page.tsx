import type { Metadata } from "next";
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { Misses, MissedGames, SealsByDay } from "@/components/live/RecordGames";
import {
  Calibration,
  MarketByVersion,
  MeasuresTable,
  Progress,
  RevisionsTable,
  VersionLinks,
  VersionsTable,
  progressTitle,
} from "@/components/live/RecordParts";
import { StageBBlock, TestingRow, type TestingLines } from "@/components/live/RecordTesting";
import { ChanceWall, DayWall, WallKey, WallNav, wallNote } from "@/components/live/RecordWall";
import { Ticker } from "@/components/live/Ticker";
import { Figure, Figures } from "@/components/ui/Figures";
import { Empty, Note } from "@/components/ui/Note";
import { OpenRow } from "@/components/ui/OpenRow";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { Tabs } from "@/components/ui/Tabs";
import { TextLink } from "@/components/ui/TextLink";
import { loadDayView, todayEtDate } from "@/lib/live-data/day-loader";
import {
  getLiveState,
  getSeasonGames,
  getSeasonLedger,
  getShadowV2a,
  getShadowV2m,
  getShadowV4,
  getShadowV5,
} from "@/lib/live-data/published";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_PUBLISH_ET_DATE, referenceVersionsOf } from "@/lib/season/params-v2m-publish";
import { V4_FIRST_ET_DATE } from "@/lib/season/params-v4";
import { V5_FIRST_ET_DATE } from "@/lib/season/params-v5-live";
import { POLICY_REVISIONS, currentPolicyRevision, modelPolicyLabel } from "@/lib/season/policy-revisions";
import type { GameStatus } from "@/lib/season/types";
import { formatShortDay } from "@/lib/utils/dates";
import { SMALL_SAMPLE_GAMES, calibrationBins, marketByVersion, versionLedger, withRecordSplit } from "@/lib/view/record";
import { RECORD_CSV_COLUMNS } from "@/lib/view/record-csv";
import { favoritesNote, favoritesWon, missedCount, scoredCount, versionRole, type RecordEntry } from "@/lib/view/record-measures";
import { favoriteSummary, firstSealEtDate, hasInjuryTerm, sameScoredGames, versionShort } from "@/lib/view/record-page";
import {
  biggestMisses,
  chanceColumns,
  chanceOpen,
  defaultWall,
  pendingLabel,
  pendingWord,
  recordHref,
  recordVersion,
  recordWall,
  versionsHeading,
  wallDays,
  wallWindow,
  type WallKind,
} from "@/lib/view/record-wall";
import { shadowV2aLines } from "@/lib/view/shadow-v2a";
import { shadowV2mLines, stageBLines } from "@/lib/view/shadow-v2m";
import { shadowV4Lines } from "@/lib/view/shadow-v4";
import { shadowV5Lines } from "@/lib/view/shadow-v5";
import { v2cRecordLines } from "@/lib/view/v2c-record";
import { LEDGER_URL } from "@/lib/view/site-links";

export const metadata: Metadata = {
  title: "Track record",
  description:
    "548's public record, per model version: forecasts sealed before tip, scored after the final, with Brier score, log loss, accuracy and every missed seal.",
  alternates: { canonical: "/record" },
};

/** How anyone checks the seals against GitHub's own logs of the runs that made them, and what that does not show. */
const RUN_LOGS_URL = "https://github.com/bilguutei2k/playoff-pulse/blob/main/docs/live/run-logs.md";

const MISSES = 8;

/** The time of this response, for what to call a game without a result. */
const renderTime = () => Date.now();

const OWN_SEALS = "Each version on its own scored seal; lower is better for both measures. No version is claimed to beat another here.";

/** The models that seal beside the published one, in the order they began: numbers and caveats from their own helpers. */
function modelsInTesting({
  v4,
  v5,
  v2c,
  v2m,
  v2a,
}: {
  v4: ReturnType<typeof shadowV4Lines>;
  v5: ReturnType<typeof shadowV5Lines>;
  v2c: ReturnType<typeof v2cRecordLines>;
  v2m: ReturnType<typeof shadowV2mLines>;
  v2a: ReturnType<typeof shadowV2aLines>;
}): TestingLines[] {
  const list: Array<TestingLines | null> = [
    v4 && {
      ...v4,
      same: v4.sameGames && {
        ...v4.sameGames,
        caption: "Brier score and log loss of v4, v2 and v1 on the games all three have scored, each on its own seal.",
        note: OWN_SEALS,
      },
      about: "v4 seals every game beside v2 and keeps its own record from its first seal. It changes no published number.",
      more: { href: "/how-it-works/method#roster-state", label: "What v4 is" },
    },
    v5 && {
      ...v5,
      same: v5.sameGames && {
        ...v5.sameGames,
        caption: "Brier score and log loss of v5, v4, v2 and v1 on the games all four have scored, each on its own seal.",
        note: OWN_SEALS,
      },
      about:
        "v5 is v4 with one more reading of each player: how his team did with him on the floor compared with when he sat. It seals every game beside v2 and v4 and keeps its own record from its first seal. It changes no published number.",
      more: { href: "/how-it-works/method#roster-state", label: "What v5 is" },
    },
    {
      heading: v2c.heading,
      lead: v2c.lead,
      scored: v2c.scored,
      same: v2c.scored && {
        games: v2c.scored.games,
        rows: v2c.scored.rows,
        caption: "Brier score and log loss of v2c and v2 on the counted games, v2c computed from v2's sealed forecast.",
        note: "Lower is better for both measures. No version is claimed to beat another here.",
      },
      about: v2c.what,
    },
    v2m && {
      ...v2m,
      about:
        "v2m is v2 with a new rule for a player's expected minutes. It seals every game beside v2 and keeps its own record from its first seal. It changes no published number.",
      more: { href: "/how-it-works/method#minutes-in-testing", label: "What v2m is" },
    },
    v2a && {
      ...v2a,
      about:
        "v2a is v2m with one change: how likely a player listed questionable, probable or available is to sit out depends on his expected minutes. Out and doubtful are unchanged. It seals every game beside the published model and keeps its own record from its first seal. It changes no published number.",
    },
  ];
  return list.filter((lines) => lines !== null);
}

export default async function RecordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // The season's rows from the job's month files (no driver lists; this page needs none).
  const [query, today, liveState, ledger, games, shadowV4, shadowV5, shadowV2m, shadowV2a] = await Promise.all([
    searchParams,
    loadDayView(todayEtDate()),
    getLiveState(),
    getSeasonLedger(),
    getSeasonGames(),
    getShadowV4(),
    getShadowV5(),
    getShadowV2m(),
    getShadowV2a(),
  ]);

  // The published model first, then its references: whatever the state names, never a fixed list.
  const versions = [liveState.modelVersion, ...referenceVersionsOf(liveState)];
  const records: RecordEntry[] = versions.map((version) => {
    const rows = versionLedger(ledger, version);
    return {
      version,
      short: versionShort(version),
      published: version === liveState.modelVersion,
      injuries: hasInjuryTerm(ledger, version),
      record: liveState.records[version] ? withRecordSplit(liveState.records[version], ledger) : null,
      ledger: rows,
      favorites: favoriteSummary(rows.scored),
      since: firstSealEtDate(ledger, version),
    };
  });
  const headline = records[0];
  const references = records.slice(1);
  const chosen = recordVersion(query, versions);
  const entry = records.find((item) => item.version === chosen) ?? headline;
  const { record, favorites } = entry;
  const { scored, pending, missed } = entry.ledger;
  const scoredGames = scoredCount(entry);
  const missedGames = missedCount(entry);

  // The wall: ten days at a time, or every scored game by its favorite's chance.
  const now = renderTime();
  // The stored games say what is over or postponed; today's scoreboard knows more, and is read last.
  const statuses = new Map<string, GameStatus>(
    [...games.filter((game) => game.status !== "scheduled" && game.status !== "in-progress"), ...today.games].map((game) => [game.id, game.status]),
  );
  const days = wallDays(entry.ledger, now, statuses);
  const { wall, from } = recordWall(query, { published: entry.published, scored: scored.length });
  const shown = wallWindow(days, from);
  const columns = wall === "chance" ? chanceColumns(scored) : null;
  const tiles = columns ? columns.flatMap((column) => column.tiles) : shown.days.flatMap((day) => day.tiles);
  const waiting = new Set(tiles.filter((tile) => tile.state === "pending").map((tile) => tile.gameId));
  const pendingKey = pendingLabel(pending.filter((seal) => waiting.has(seal.gameId)).map((seal) => pendingWord(seal, now, statuses)));
  const model = entry.published ? null : entry.version;
  const address = (view: { wall: WallKind; from: string | null }) =>
    recordHref({ model, from: view.from, wall: view.wall === defaultWall(entry.published, scored.length) ? null : view.wall });

  const misses = biggestMisses(scored, MISSES);
  const small = scoredGames < SMALL_SAMPLE_GAMES;
  // Past its own 500 the shown version drops its label, and the table beside it may still hold smaller records.
  const stillSmall = small ? [] : records.filter((item) => scoredCount(item) < SMALL_SAMPLE_GAMES).map((item) => item.short);
  const revision = currentPolicyRevision(liveState.modelVersion, liveState.generatedAt);
  // v2's record by policy revision, whether v2 is published or a reference.
  const revised = records.find((item) => item.record?.policyRevisions) ?? null;
  const revisions = revised?.record?.policyRevisions ?? null;
  const v2mPublished = liveState.modelVersion === V2M_MODEL_VERSION;
  const same = references.length > 0 && references.every((item) => sameScoredGames(headline.ledger, item.ledger));
  // Published and reference versions, each on its own count; versions in testing carry no market line.
  const markets = marketByVersion(records).map((market, index) => ({
    ...market,
    short: records[index].short,
    label: `${records[index].short} ${versionRole(records[index])}`,
  }));

  // Once v2m is published it leads the page, and its section is Stage B's alone.
  const testing = modelsInTesting({
    v4: shadowV4Lines(shadowV4, V4_FIRST_ET_DATE),
    v5: shadowV5Lines(shadowV5, V5_FIRST_ET_DATE),
    v2c: v2cRecordLines(ledger),
    v2m: v2mPublished ? null : shadowV2mLines(shadowV2m),
    v2a: shadowV2aLines(shadowV2a),
  });
  const stageB = v2mPublished && shadowV2m?.stageB ? stageBLines(shadowV2m.stageB) : null;

  return (
    <>
      <Ticker view={today.games.length > 0 ? today : undefined} />
      <PageStamp generatedAt={liveState.generatedAt} />
      <main className="pp-container re-page">
        <PageTitle
          title="Track record"
          aside={
            <Tabs
              label="Model version"
              current={entry.version}
              items={records.map((item) => ({
                key: item.version,
                label: `${item.short}, ${versionRole(item)}`,
                href: recordHref({ model: item.published ? null : item.version }),
              }))}
            />
          }
        />

        <div className="re-figs">
          <Figures columns={4} phoneColumns={2}>
            <Figure value={favoritesWon(favorites)} label={favoritesNote(favorites, scored.length)} />
            <Figure
              value={record?.brier === null || !record ? "–" : record.brier.toFixed(3)}
              label={
                record && record.baselineBrier !== null ? (
                  <>
                    Brier, {record.baselineBrier.toFixed(3)} for <a href="#baseline">a baseline</a>
                  </>
                ) : (
                  "Brier, after the first final"
                )
              }
            />
            <Figure value={missedGames} label="Tipped without a seal" />
            <Figure
              value={record?.noFinalSeal === null ? "n/a" : (record?.noFinalSeal ?? 0)}
              label={record?.noFinalSeal === null ? `No final seal: ${entry.short} seals once` : "No final seal"}
            />
          </Figures>
        </div>

        <section aria-labelledby="wall-title" className="re-wall-sec">
          <SectionHead
            id="wall-title"
            title={
              <>
                <span className="v-wide">Every game, as sealed</span>
                <span className="v-narrow">Every game</span>
              </>
            }
            note={columns ? <span className="re-marks-note">By chance: solid tiles should reach the marks</span> : wallNote(shown, days.length)}
            right={
              days.length > 0 ? (
                <>
                  {chanceOpen(scored.length) ? (
                    <Tabs
                      label="The wall"
                      current={wall}
                      items={[
                        { key: "day", label: "By day", href: address({ wall: "day", from }) },
                        { key: "chance", label: "By chance", href: address({ wall: "chance", from }) },
                      ]}
                    />
                  ) : null}
                  <WallKey tiles={tiles} pending={pendingKey} />
                </>
              ) : undefined
            }
          />
          {days.length === 0 ? (
            <Empty title="No scored games yet.">The first appear after the first sealed games finish.</Empty>
          ) : (
            <>
              <a href="#progress-title" className="re-skip">
                Skip the tiles
              </a>
              {columns ? <ChanceWall columns={columns} /> : <DayWall window={shown} />}
              {columns ? null : <WallNav window={shown} href={(first) => address({ wall: "day", from: first })} label="Other days" />}
              {columns && missed.length > 0 ? (
                <Note>
                  {missed.length === 1 ? "One missed game has" : `${missed.length} missed games have`} no number and no tile here;{" "}
                  <SiteLink href="#missed">{missed.length === 1 ? "it is" : "they are"} listed below</SiteLink>.
                </Note>
              ) : null}
            </>
          )}
        </section>

        <section aria-labelledby="progress-title" className="v-sec">
          <SectionHead
            id="progress-title"
            title={progressTitle(entry)}
            note={small ? <span className="v-wide">Small sample: below {SMALL_SAMPLE_GAMES}, results say little about skill</span> : undefined}
          />
          <Progress scored={scoredGames} />
          {small ? (
            <div className="v-narrow">
              <Note>Small sample: below {SMALL_SAMPLE_GAMES}, results say little about skill.</Note>
            </div>
          ) : null}
        </section>

        <div className="v-duo v-sec">
          <section aria-labelledby="misses-title" className="re-misses">
            <SectionHead
              id="misses-title"
              title="Biggest misses"
              right={
                <span className="re-wide-link">
                  <TextLink href={LEDGER_URL}>Every seal, on GitHub</TextLink>
                </span>
              }
            />
            {misses.length === 0 ? (
              <Empty title={scored.length === 0 ? "No scored games yet." : "No sealed favorite has lost yet."} />
            ) : (
              <Misses games={misses} />
            )}
            <p className="re-narrow-link">
              <TextLink href={LEDGER_URL}>Every seal, on GitHub</TextLink>
            </p>
          </section>
          <section aria-labelledby="versions-title">
            <SectionHead id="versions-title" title={versionsHeading(records.length)} note="Each keeps its own record" />
            <VersionsTable entries={records} />
          </section>
        </div>
        <div className="re-after-duo">
          <Note id="baseline">
            Brier is the squared miss: 0 is perfect, 0.25 is a coin flip. The baseline always gives the home team the prior
            home-win rate, on the same games. No version is claimed to beat another, the baseline or the market.
            {stillSmall.length > 0
              ? ` Small sample for ${stillSmall.join(" and ")}: below ${SMALL_SAMPLE_GAMES}, results say little about skill.`
              : null}
          </Note>
        </div>

        <div className="v-duo v-sec">
          <section aria-labelledby="calibration">
            <SectionHead id="calibration" title="Calibration" note={`Do ${entry.short}'s percentages hold?`} />
            <Calibration bins={calibrationBins(scored)} scored={scored.length} short={entry.short} />
          </section>
          <section aria-labelledby="market">
            <SectionHead id="market" title="Market comparison" />
            <MarketByVersion entries={markets} />
          </section>
        </div>

        <section aria-labelledby="full-title" className="v-sec">
          <SectionHead id="full-title" title="The full record" note="Sealed before tip. Scored after the final. Never backfilled." />
          <p className="re-lead">
            {records
              .map((item) => {
                const what = item.published
                  ? `${modelPolicyLabel(item.version, revision)}, the published model${v2mPublished && V2M_PUBLISH_ET_DATE ? ` since ${formatShortDay(V2M_PUBLISH_ET_DATE)}` : ""}`
                  : `${item.version}, ${references.length > 1 ? "a" : "the"} reference beside it`;
                return `${item.short} is ${what}${item.injuries ? "" : ", without the injury term"}.`;
              })
              .join(" ")}{" "}
            Each version keeps its own record
            {revisions && revised ? `; ${revised.short}'s spans policy revisions 0 to ${POLICY_REVISIONS.at(-1)!.revision}, listed below` : ""}.
            {references.length === 0
              ? ""
              : same
                ? ` All have scored the same ${scoredCount(headline)} games, each on its own seals.`
                : " They have scored different games, so their numbers are not a head-to-head."}
            {v2mPublished && headline.since
              ? ` ${headline.short}'s record starts at its first seal, ${formatShortDay(headline.since)}; ${references.map((item) => item.short).join("'s and ")}'s continue unchanged.`
              : ""}
          </p>

          <div className="re-rows">
            <OpenRow
              summary={
                <>
                  <h3 className="re-row-name">Every scored seal of {entry.short}, by day</h3>
                  <span className="re-row-note">{shown.range ?? "None yet"}</span>
                </>
              }
            >
              {scored.length === 0 ? (
                <Empty title="No scored games yet.">The first appear after the first sealed games finish.</Empty>
              ) : (
                <>
                  <p className="re-row-text v-prose">
                    The scored seal is the final seal when one exists, else the reissued seal, else the original morning seal.
                    The figure at the end of a row is its Brier score.
                    {references.length > 0 ? (
                      <>
                        {" "}
                        For the others, choose{" "}
                        <VersionLinks
                          entries={records.filter((item) => item !== entry)}
                          href={(item) => recordHref({ model: item.published ? null : item.version })}
                        />
                        .
                      </>
                    ) : null}
                  </p>
                  <WallNav window={shown} href={(first) => address({ wall, from: first })} label="Other days of the list" />
                  <SealsByDay games={scored} missed={missed} days={shown.days} />
                  <WallNav window={shown} href={(first) => address({ wall, from: first })} label="Other days of the list, again" />
                </>
              )}
            </OpenRow>
            <OpenRow
              summary={
                <>
                  <h3 className="re-row-name">Every measure, and what it means</h3>
                  <span className="re-row-note">{records.map((item) => item.short).join(", ")}</span>
                </>
              }
            >
              <MeasuresTable entries={records} />
            </OpenRow>
            {revisions && revised ? (
              <OpenRow
                summary={
                  <>
                    <h3 className="re-row-name">{revised.short}&apos;s policy revisions</h3>
                    <span className="re-row-note">Descriptive, not a comparison</span>
                  </>
                }
              >
                <RevisionsTable entry={revised} revisions={revisions} />
                <Note>
                  {revised.short} keeps one version and one record; changes made after its registered test are labeled as
                  revisions, each in force from its pull request&apos;s merge. Seals counts every morning, reissued and final
                  seal issued under a revision. Each game is filed once, under the seal it is scored on (final, else
                  reissued, else original morning), so a game sealed in the morning under one revision and finally under the
                  next counts under the next. The revisions cover different games and dates and are not a comparison of
                  policies. The registered injury test covers revision 0&apos;s final-point endpoint only.{" "}
                  <SiteLink href="/how-it-works/method#policy-revisions">What each revision changed</SiteLink>.
                </Note>
              </OpenRow>
            ) : null}
          </div>

          <div id="missed" className="re-missed-block">
            <h3>Missed seals</h3>
            {missed.length === 0 ? (
              <p>
                {scored.length + pending.length === 0
                  ? `None: ${entry.short} has not sealed a game yet.`
                  : `Every game sealed before tip: ${entry.short} has missed none of the games it should have sealed.`}
              </p>
            ) : (
              <MissedGames missed={[...missed].sort((a, b) => b.tipUtc.localeCompare(a.tipUtc))} />
            )}
          </div>
        </section>

        <div className={stageB ? "v-duo v-sec" : "v-sec"}>
          <section aria-labelledby="testing-title">
            <SectionHead id="testing-title" title="In testing" note="Not the published forecast" />
            <p className="re-lead">
              These models make their own numbers for the same games and keep their own records. None changes a published
              number, and no version is claimed to beat another. Below {SMALL_SAMPLE_GAMES} games their results say little
              about skill.
            </p>
            <div className="re-rows">
              {testing.map((lines) => (
                <TestingRow key={lines.heading} lines={lines} />
              ))}
            </div>
          </section>
          {stageB ? (
            <section aria-labelledby="stage-b-title">
              <SectionHead id="stage-b-title" title="v2m against v2" note="One registered reading" />
              <div className="re-stage v-prose">
                <p>
                  v2m&apos;s one registered check against v2, the model it replaced, on the same games, each on its own sealed
                  forecast. It is formed once and never recomputed.
                </p>
                <StageBBlock lines={stageB} />
                {stageB.reading ? null : (
                  <p>
                    Until it is formed, no difference between the two is shown here.{" "}
                    <SiteLink href="/how-it-works/method#minutes">What changed in v2m</SiteLink>.
                  </p>
                )}
              </div>
            </section>
          ) : null}
        </div>

        <section aria-labelledby="ledger-title" className="v-sec">
          <SectionHead id="ledger-title" title="The ledger" note="Public and append-only" />
          <div className="re-ledger">
            <div>
              <TextLink href={LEDGER_URL}>Open on GitHub</TextLink>
              <p>
                Every seal is written before tip and never edited. Morning, reissued and final seals are separate rows, each
                with its true time and, since Nov 6, its policy revision. Those times are the job&apos;s own clock.
              </p>
            </div>
            <div>
              <TextLink href={RUN_LOGS_URL}>Check it against GitHub&apos;s logs</TextLink>
              <p>
                GitHub keeps a log of each run that seals forecasts, with its own time on every line. The logs are saved daily
                and signed by GitHub, so anyone can compare a seal&apos;s number and time with them. They rest on GitHub:
                nobody else watched.
              </p>
            </div>
            <div>
              <a href="/record.csv" download className="v-link">
                Download the record (CSV)
              </a>
              <p>
                The games on this page, one row per game and version ({records.map((item) => item.short).join(", ")}), from the
                same files, so the totals match. Columns: {RECORD_CSV_COLUMNS.join(", ")}. et_date is the Eastern date, the
                other times are UTC; the seal is the scored one (final, else reissued, else morning); home_won is 1 or 0;
                status is scored, no final seal, pending or missed.
              </p>
            </div>
          </div>
        </section>
      </main>
    </>
  );
}
