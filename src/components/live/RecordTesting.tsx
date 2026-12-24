import { SiteLink } from "@/components/layout/SiteLink";
import { OpenRow } from "@/components/ui/OpenRow";
import type { StageBLines } from "@/lib/view/shadow-v2m";

/** A small-sample label with its first words in ink. */
function Label({ text }: { text: string }) {
  const split = text.indexOf(":") + 1;
  return (
    <p>
      <b>{text.slice(0, split)}</b>
      {text.slice(split)}
    </p>
  );
}

/** Stage B: progress until the one registered reading is formed, then the reading in its registered words. */
export function StageBBlock({ lines }: { lines: StageBLines }) {
  if (!lines.reading) return <p>{lines.progress}</p>;
  return (
    <>
      <p>
        <b>Stage B reading: {lines.reading.word}</b>
      </p>
      <p>{lines.reading.statistic}</p>
      {lines.reading.shortSeason ? <p>{lines.reading.shortSeason}</p> : null}
      <p>{lines.reading.caveat}</p>
    </>
  );
}

/** What a model in testing has to show: its helper's lines (lib/view/shadow-*, v2c-record), with nothing left out. */
export type TestingLines = {
  heading: string;
  lead: string;
  /** Null until a game is scored: the lead says so. */
  scored: {
    games: number;
    /** Its own Brier score and log loss; absent where `rows` carries them. */
    brier?: string;
    logLoss?: string;
    smallSample: string | null;
    status?: string;
    progress?: string;
  } | null;
  /** Several versions on the same games, in a fixed order that is never by score. */
  same?: { games: number; rows: ReadonlyArray<{ label: string; brier: string; logLoss: string }>; caption: string; note: string } | null;
  notAReading?: string;
  stageB?: StageBLines | null;
  about: string;
  more?: { href: string; label: string };
};

/** "Roster-state model v4" from "In testing: roster-state model v4": the section says the first words once. */
export function testingName(heading: string): string {
  const text = heading.replace(/^In testing: /, "");
  // A version's name keeps its small letter ("v2c"); a word takes a capital.
  return /^v\d/.test(text) ? text : `${text[0].toUpperCase()}${text.slice(1)}`;
}

/**
 * One model in testing, as a row that opens. Closed it gives its name and its count and no
 * score, so nothing here sets one version's numbers beside another's; every caveat that belongs
 * to its numbers opens with them.
 */
export function TestingRow({ lines }: { lines: TestingLines }) {
  const { scored, same } = lines;
  return (
    <OpenRow
      summary={
        <>
          <h3 className="re-row-name">{testingName(lines.heading)}</h3>
          <span className="re-row-note">{scored ? `${scored.games} ${scored.games === 1 ? "game" : "games"}` : "No games yet"}</span>
        </>
      }
    >
      <div className="re-testing v-prose">
        <p>{lines.lead}</p>
        {scored?.status ? (
          <p>
            <b>{scored.status}</b> {scored.progress}.
          </p>
        ) : null}
        {scored?.brier && scored.logLoss ? (
          <dl className="re-testing-figs">
            <div>
              <dt>Scored games</dt>
              <dd>{scored.games}</dd>
            </div>
            <div>
              <dt>Brier score</dt>
              <dd>{scored.brier}</dd>
            </div>
            <div>
              <dt>Log loss</dt>
              <dd>{scored.logLoss}</dd>
            </div>
          </dl>
        ) : null}
        {scored?.smallSample ? <Label text={scored.smallSample} /> : null}
        {same ? (
          <>
            <table className="v-table re-same">
              <caption className="sr-only">{same.caption}</caption>
              <thead>
                <tr>
                  <th scope="col" className="v-left">
                    The same {same.games} {same.games === 1 ? "game" : "games"}
                  </th>
                  <th scope="col">Brier</th>
                  <th scope="col">Log loss</th>
                </tr>
              </thead>
              <tbody>
                {same.rows.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td>{row.brier}</td>
                    <td>{row.logLoss}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="v-gray">{same.note}</p>
          </>
        ) : null}
        {lines.notAReading ? <p>{lines.notAReading}</p> : null}
        {lines.stageB ? <StageBBlock lines={lines.stageB} /> : null}
        <p className="v-gray">
          {lines.about}
          {lines.more ? (
            <>
              {" "}
              <SiteLink href={lines.more.href}>{lines.more.label}</SiteLink>.
            </>
          ) : null}
        </p>
      </div>
    </OpenRow>
  );
}
