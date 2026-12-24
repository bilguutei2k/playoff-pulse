import type { CSSProperties } from "react";
import { MoveBar } from "@/components/charts/SmallBars";
import { TitleRibbon } from "@/components/charts/TitleRibbon";
import { DayTile, Wall } from "@/components/games/DayWall";
import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLink } from "@/components/live/TeamLink";
import { Empty, Note } from "@/components/ui/Note";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { formatChance } from "@/lib/utils/format";
import { formatLongDay, pacificZone } from "@/lib/utils/dates";
import { moveScale } from "@/lib/view/charts/bars";
import type { DayView } from "@/lib/view/day";
import { missingLines } from "@/lib/view/day-copy";
import { DAY_MOVE_POINTS, modelMoveNote, moveGameText, movesTitle, type DayMoves } from "@/lib/view/day-moves";
import { dayHref } from "@/lib/view/day-nav";
import type { RecordBlock } from "@/lib/view/day-record";
import { wallTile } from "@/lib/view/day-wall";
import { basisSummary } from "@/lib/view/injury-report";
import type { ChartSeries } from "@/lib/view/odds-chart";
import { teamColor, teamHref, type TeamLine } from "@/lib/view/teams";

/** "beat the Suns 119–113": its last word, the score, never breaks. */
function Why({ text }: { text: string }) {
  const cut = text.lastIndexOf(" ") + 1;
  return (
    <span className="gs-move-why">
      {text.slice(0, cut)}
      <span className="whitespace-nowrap">{text.slice(cut)}</span>
    </span>
  );
}

/** Every team whose playoff chance moved three points or more, beside what it did. The two are set side by side; the page does not say one made the other. */
export function MovedPanel({ moved, today, children }: { moved: DayMoves; today: string; children?: React.ReactNode }) {
  const scale = moveScale(moved.moves.map((move) => move.change));
  const change = moved.moves.length > 0 ? modelMoveNote(moved) : null;
  return (
    <section aria-labelledby="moved">
      <SectionHead id="moved" title={movesTitle(moved, today)} note="Chance to make the playoffs" />
      {moved.moves.length === 0 ? (
        <Empty title={`No team's chance moved ${DAY_MOVE_POINTS} points${moved.open ? " yet" : ""}.`} action={<TextLink href="/odds">All odds</TextLink>} />
      ) : (
        <ul className="gs-moves">
          {moved.moves.map((move) => (
            <li key={move.teamId}>
              <SiteLink href={teamHref(move.teamId)} className="v-go gs-move">
                <TeamLink teamId={move.teamId} link={false} strong logo={28} />
                <Why text={moveGameText(move)} />
                <MoveBar change={move.change} scale={scale} color={teamColor(move.teamId)} />
                <span className="gs-move-now v-num">
                  <span className="sr-only">points, now </span>
                  {formatChance(move.now)}
                </span>
              </SiteLink>
            </li>
          ))}
        </ul>
      )}
      {change ? <Note>{change}</Note> : null}
      {children}
    </section>
  );
}

/** Title odds day by day, up to the day shown. */
export function TitleRacePanel({ series }: { series: ChartSeries }) {
  return (
    <section aria-labelledby="title-race">
      <SectionHead id="title-race" title="Title race" right={<TextLink href="/odds">All odds</TextLink>} />
      <TitleRibbon series={series} />
      <Note>Midseason playoff odds are not claimed to be well calibrated, and no skill is claimed for title odds.</Note>
    </section>
  );
}

/** Tiles of the next game day beside the record: the first to tip, as drawn. */
const NEXT_IN_COLUMN = 3;

/** The next day with games, as projections: a hill, the chance and who is missing. `whole` shows every game, on a day without its own. */
export function NextDayPanel({ view, lines, whole = false }: { view: DayView; lines: Record<string, TeamLine>; whole?: boolean }) {
  const waiting = view.games.filter((game) => game.status === "scheduled");
  const shown = whole ? waiting : waiting.slice(0, NEXT_IN_COLUMN);
  if (shown.length === 0) return null;
  const projections = shown.flatMap((game) => (game.projection ? [game.projection] : []));
  const basis = basisSummary(projections.filter((projection) => projection.withInjuries).map((projection) => projection.basis), view.etDate);
  const more = waiting.length > shown.length;
  return (
    <section aria-labelledby="next-day" className={whole ? "gs-next-whole" : undefined}>
      <SectionHead
        id="next-day"
        title={whole ? formatLongDay(view.etDate) : formatLongDay(view.etDate).split(",")[0]}
        note={projections.length > 0 ? "Projections, never scored" : "Sealed before tip"}
        right={more ? <TextLink href={dayHref(view.etDate, view.todayEtDate)}>{`All ${view.games.length} games`}</TextLink> : undefined}
      />
      <Wall count={whole ? shown.length : NEXT_IN_COLUMN} label={`Games on ${formatLongDay(view.etDate)}`} tall>
        {shown.map((game) => (
          <li key={game.id}>
            <DayTile
              game={game}
              tile={wallTile(game, { lines, modelVersion: view.modelVersion, kind: view.kind })}
              zone={pacificZone(game.tipUtc)}
              under={missingLines(game.absences) ?? ["Before injuries"]}
            />
          </li>
        ))}
      </Wall>
      {basis ? <Note>{basis}</Note> : null}
    </section>
  );
}

/** The record so far, one mark a game to 500. */
export function RecordPanel({ block, missed }: { block: RecordBlock | null; missed: number }) {
  return (
    <section aria-labelledby="track-record">
      <SectionHead id="track-record" title="Track record" right={<TextLink href="/record">Full record</TextLink>} />
      {block ? (
        <>
          <p className="gs-count">
            <b>{block.won}</b> of {block.decided} favorites won <span className="v-gray">548 expected {block.expected}</span>
          </p>
          <svg
            className="gs-marks"
            viewBox={`0 0 ${block.marks.width} ${block.marks.height}`}
            preserveAspectRatio="none"
            style={{ "--rows": block.marks.rows } as CSSProperties}
            role="img"
            aria-label={`One mark a game: ${block.note}`}
          >
            <path d={block.marks.next} fill="#e6e6e6" />
            <path d={block.marks.even} fill="#8a8a8a" />
            <path d={block.marks.won} fill="var(--color-ink)" />
            <path d={block.marks.lost} fill="none" stroke="var(--color-ink)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          </svg>
          <Note>
            {block.label ? (
              <>
                <b>{block.label}</b>{" "}
              </>
            ) : null}
            {block.note}
          </Note>
        </>
      ) : (
        <Empty title="No games scored yet.">{missed > 0 ? `${missed} missed.` : "Each game counts once it is final."}</Empty>
      )}
    </section>
  );
}
