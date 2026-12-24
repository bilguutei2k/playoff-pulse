/**
 * The game page's seals: the table beside "Why" (each version's morning and final seal, the one
 * that is scored in a tile), and, for the page's last section, every seal with its chart, its
 * time, its report and its run. Words and rows come from src/lib/view/game-seals.ts.
 */
import { placeLabels, possessive, type Box, type LabelAnchor } from "@/app/game/[gameId]/labels";
import { TableScroll } from "@/components/layout/TableScroll";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { Tile } from "@/components/ui/Tile";
import { formatClockPt, formatDateTimePt, formatReportTime, formatTimePt } from "@/lib/utils/dates";
import type { DayGame } from "@/lib/view/day";
import type { GameDetail } from "@/lib/view/game";
import { favoriteText, type Favorite } from "@/lib/view/game-board";
import { sealSeries } from "@/lib/view/game-page";
import { sealHeadNote, sealNote, sealRecords, sealTable, type SealCell } from "@/lib/view/game-seals";
import { teamDisplay } from "@/lib/view/teams";
import { LEDGER_URL } from "@/lib/view/site-links";

/** The seals and results as the site published them, on GitHub. */

const TILE_WIDTH = 88;

function SealTile({ favorite: { code, percent }, label }: { favorite: Favorite; label: string }) {
  return (
    <>
      <span className="sr-only">{`${label}: ${code} ${percent}%`}</span>
      <span aria-hidden>
        <Tile kind="sealed" code={code === "Even" ? undefined : code} percent={percent} width={TILE_WIDTH} />
      </span>
    </>
  );
}

function Cell({ cell, over, empty = "" }: { cell: SealCell | null; /** The game is final. */ over: boolean; empty?: string }) {
  if (!cell) return <span className="v-gray">{empty}</span>;
  return (
    <>
      {cell.scored ? <SealTile favorite={cell.favorite} label={over ? "Scored" : "Counts so far"} /> : favoriteText(cell.favorite)}
      {cell.clock ? <small>{cell.clock}</small> : null}
    </>
  );
}

export function GameSeals({ game, detail }: { game: DayGame; detail: GameDetail }) {
  if (detail.versions.length === 0) {
    return (
      <section aria-labelledby="seals">
        <SectionHead id="seals" title="Seals" />
        <p className="ga-unsealed">
          <b>Not sealed yet.</b>{" "}
          <span className="v-gray">
            548 aims to seal a game on its morning and again in the hour before tip. Nothing can change a seal after that.
          </span>
        </p>
      </section>
    );
  }
  const table = sealTable(game, detail);
  const scored = game.status === "final";
  return (
    <section aria-labelledby="seals">
      <SectionHead id="seals" title="Seals" note={sealHeadNote(table)} />
      <table className="ga-seals">
        <caption className="sr-only">Each model version&apos;s sealed forecasts for this game, all times Pacific</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Version</span>
            </th>
            <th scope="col">
              <span className="sr-only">Morning seal{table.morningAt ? ", " : ""}</span>
              {table.morningAt ?? <span aria-hidden>Morning</span>}
            </th>
            <th scope="col">
              <span className="sr-only">Final seal{table.finalAt ? ", " : ""}</span>
              {table.finalAt ?? <span aria-hidden>Final</span>}
            </th>
            <th scope="col">Brier</th>
          </tr>
        </thead>
        <tbody>
          {table.rows.flatMap((row) => [
            <tr key={row.key}>
              <th scope="row">
                <b>{row.name}</b>
                <small>{row.note}</small>
              </th>
              <td>
                <Cell cell={row.morning} over={scored} empty="None" />
              </td>
              <td>
                <Cell cell={row.final} over={scored} empty={row.noFinal} />
              </td>
              <td>{row.brier ?? (scored ? "–" : "")}</td>
            </tr>,
            row.reissued ? (
              <tr key={`${row.key}-again`} className="ga-seal-again">
                <th scope="row">
                  <small>reissued</small>
                </th>
                <td>
                  <Cell cell={row.reissued} over={scored} />
                </td>
                <td />
                <td />
              </tr>
            ) : null,
          ])}
        </tbody>
      </table>
      <p className="v-note ga-seals-note">{sealNote(game, table)}</p>
    </section>
  );
}

/** Every seal for this game over the day, as the favored side's chance. */
function SealChart({ game, detail }: { game: DayGame; detail: GameDetail }) {
  const series = sealSeries(game, detail);
  if (!series) return null;
  const width = 400;
  const left = 50;
  const right = 368;
  const top = 22;
  const floor = 140;
  const span = series.end - series.start;
  const x = (at: string) => (span <= 0 ? (left + right) / 2 : left + ((Date.parse(at) - series.start) / span) * (right - left));
  const y = (percent: number) => top + ((100 - percent) / (100 - series.min)) * (floor - top);
  const grid = series.min === 50 ? [50, 75, 100] : series.min === 25 ? [25, 50, 75, 100] : [0, 50, 100];
  const own = series.points.filter((point) => !point.reference);
  // Another version's seal that fits exactly under one of the shown version's is left to the table.
  const covered = (ref: (typeof own)[number]) => own.some((point) => point.percent === ref.percent && Math.abs(x(point.at) - x(ref.at)) < 5);
  const reference = series.points.filter((point) => point.reference && !covered(point));
  const team = teamDisplay(series.teamId);
  // Another version's seal at or below one of the shown version's nearby takes the space under it, and
  // that seal's label goes above; one above sits beside its square.
  const near = (a: { at: string; percent: number }, b: { at: string; percent: number }) =>
    Math.abs(x(a.at) - x(b.at)) < 70 && Math.abs(y(a.percent) - y(b.percent)) < 26;
  const yieldsBelow = (ref: (typeof reference)[number], point: (typeof own)[number]) =>
    near(ref, point) && y(ref.percent) >= y(point.percent) - 8;
  const times: Array<{ at: string; x: number }> = [];
  for (const point of own.length > 0 ? own : reference) {
    const px = x(point.at);
    if (times.every((time) => Math.abs(time.x - px) >= 70)) times.push({ at: point.at, x: px });
  }
  const anchor = (px: number): LabelAnchor => (px <= left + 20 ? "start" : px >= right - 20 ? "end" : "middle");
  // Each label has a preferred spot and fallbacks; placeLabels takes the first that
  // collides with no square and no label placed before it (the shown version's first).
  const ownSquares = own.map((point) => ({ px: x(point.at), py: y(point.percent), size: point.scored ? 16 : 11 }));
  const refSquares = reference.map((point) => ({ px: x(point.at), py: y(point.percent), size: 10 }));
  const squares: Box[] = [...ownSquares, ...refSquares].map(({ px, py, size }) => ({
    left: px - size / 2,
    right: px + size / 2,
    top: py - size / 2,
    bottom: py + size / 2,
  }));
  // The joining line is in the way too: a small box every few units along it.
  const line: Box[] = ownSquares.slice(1).flatMap((to, index) => {
    const from = ownSquares[index];
    const steps = Math.ceil(Math.abs(to.px - from.px) / 6);
    return Array.from({ length: steps }, (_, step) => {
      const px = from.px + ((to.px - from.px) * step) / steps;
      const py = from.py + ((to.py - from.py) * step) / steps;
      return { left: px - 1, right: px + 1, top: py - 1, bottom: py + 1 };
    });
  });
  const ownText = (point: (typeof own)[number]) => `${point.percent}% ${point.label}`;
  const refText = (point: (typeof reference)[number]) => `${point.label} ${point.percent}%`;
  const spots = placeLabels(
    [
      ...own.map((point, index) => {
        const { px, py, size } = ownSquares[index];
        const above =
          reference.some((ref) => yieldsBelow(ref, point)) ||
          index === own.length - 1 ||
          Boolean(own[index + 1] && own[index + 1].percent < point.percent && index > 0);
        const up = { x: px, y: py - size / 2 - 6, anchor: anchor(px) };
        const down = { x: px, y: py + size / 2 + 15, anchor: anchor(px) };
        return { text: ownText(point), fontSize: 12.5, spots: above ? [up, down] : [down, up] };
      }),
      ...reference.map((point, index) => {
        const { px, py } = refSquares[index];
        const flip = px > right - 60;
        const below = own.some((other) => yieldsBelow(point, other));
        const side = { x: flip ? px - 12 : px + 12, y: py + 4, anchor: (flip ? "end" : "start") as LabelAnchor };
        const under = { x: flip ? px + 5 : px - 5, y: py + 20, anchor: (flip ? "end" : "start") as LabelAnchor };
        const over = { x: flip ? px + 5 : px - 5, y: py - 10, anchor: (flip ? "end" : "start") as LabelAnchor };
        return { text: refText(point), fontSize: 12, spots: [...(below ? [under, side, over] : [side, over, under]), { ...side, y: py + 12 }, { ...side, y: py - 6 }] };
      }),
    ],
    [...squares, ...line],
    width,
  );
  return (
    <svg
      viewBox={`0 0 ${width} 184`}
      className="ga-seal-chart"
      role="img"
      aria-label={`${possessive(team.shortName)} chance in each seal: ${series.points.map((point) => `${point.label} ${point.percent}% at ${formatTimePt(point.at)}`).join(", ")}.`}
    >
      {grid.map((tick) => (
        <g key={tick}>
          <line x1={40} x2={394} y1={y(tick)} y2={y(tick)} stroke="var(--color-line)" />
          <text x={34} y={y(tick) + 4} fontSize={12} fill="var(--color-ink-2)" textAnchor="end">
            {tick}%
          </text>
        </g>
      ))}
      {own.length > 1 ? (
        <polyline points={own.map((point) => `${x(point.at)},${y(point.percent)}`).join(" ")} fill="none" stroke="var(--color-ink)" strokeWidth={2} />
      ) : null}
      {own.map((point, index) => {
        const { px, py, size } = ownSquares[index];
        const spot = spots[index];
        return (
          <g key={point.key}>
            <rect x={px - size / 2} y={py - size / 2} width={size} height={size} fill="var(--color-ink)" />
            <text x={spot.x} y={spot.y} fontSize={12.5} fill="var(--color-ink)" textAnchor={spot.anchor}>
              <tspan fontWeight={700}>{point.percent}%</tspan> <tspan fill="var(--color-ink-2)">{point.label}</tspan>
            </text>
          </g>
        );
      })}
      {reference.map((point, index) => {
        const { px, py } = refSquares[index];
        const spot = spots[own.length + index];
        return (
          <g key={point.key}>
            <rect x={px - 5} y={py - 5} width={10} height={10} fill="var(--color-page)" stroke="var(--color-ink)" strokeWidth={2} />
            <text x={spot.x} y={spot.y} fontSize={12} fill="var(--color-ink-2)" textAnchor={spot.anchor}>
              {refText(point)}
            </text>
          </g>
        );
      })}
      {times.map((time) => (
        <text key={time.at} x={time.x} y={178} fontSize={12} fill="var(--color-ink-2)" textAnchor={anchor(time.x)}>
          {formatClockPt(time.at)}
        </text>
      ))}
    </svg>
  );
}

function margin(points: number, game: DayGame): string {
  if (Math.abs(points) < 0.05) return "Even";
  return `${teamDisplay(points > 0 ? game.homeId : game.awayId).code} by ${Math.abs(points).toFixed(1)}`;
}

/** Every seal as the ledger has it: what each said, when, from which report, in which run. */
export function SealLedger({ game, detail }: { game: DayGame; detail: GameDetail }) {
  const rows = sealRecords(game, detail);
  const series = sealSeries(game, detail);
  return (
    <>
      <p className="v-small ga-lead">
        {series ? `${possessive(teamDisplay(series.teamId).shortName)} chance in each seal, by the clock. Squares: the version shown above; outlined, the others where they differ.` : null}
      </p>
      <SealChart game={game} detail={detail} />
      <TableScroll label="Every seal for this game">
        <table className="v-table ga-ledger">
          <caption className="sr-only">Every seal for this game as the ledger has it</caption>
          <thead>
            <tr>
              <th scope="col" className="v-left">Version</th>
              <th scope="col" className="v-left">Seal</th>
              <th scope="col" className="v-left">Issued</th>
              <th scope="col">Chance</th>
              <th scope="col">Margin</th>
              <th scope="col" className="v-left">Injury report</th>
              <th scope="col" className="v-left">Ratings</th>
              <th scope="col" className="v-left">Run</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className="v-left">
                  {row.version}
                  {row.policyRevision === null ? null : <span className="v-gray">, revision {row.policyRevision}</span>}
                </th>
                <td className="v-left">
                  {row.kind}
                  {row.scored ? (
                    <>
                      , <b>scored</b>
                    </>
                  ) : null}
                  {row.inputsIncomplete ? <span className="v-gray">, incomplete</span> : null}
                </td>
                <td className="v-left">{formatDateTimePt(row.at)}</td>
                <td>{favoriteText(row.favorite)}</td>
                <td>{margin(row.margin, game)}</td>
                <td className="v-left">{row.reportAt ? formatReportTime(row.reportAt, game.etDate) : "None"}</td>
                <td className="v-left ga-hash">{row.ratingsHash}</td>
                <td className="v-left ga-hash">{row.runId}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>
      <p className="v-note">
        Ratings is the fingerprint of the ratings a seal was made from, Run the job on GitHub that wrote it.{" "}
        <TextLink href={LEDGER_URL}>The ledger on GitHub</TextLink>
      </p>
    </>
  );
}
