// The game page's table of seals as plain data: one row a model version, the morning seal, the
// final one, and which of them is scored. A seal is printed exactly as it was written; an
// earlier one that a later seal replaced keeps its own place. Pure; tests in
// tests/view-game-seals.test.ts.

import { sealPolicyRevision } from "@/lib/season/policy-revisions";
import type { SealRow } from "@/lib/season/types";
import { formatClockPt, formatTimePt } from "@/lib/utils/dates";
import type { DayGame } from "@/lib/view/day";
import type { GameDetail, VersionRole } from "@/lib/view/game";
import { favoriteOf, type Favorite } from "@/lib/view/game-board";
import { versionShort } from "@/lib/view/game-page";

export type SealCell = {
  favorite: Favorite;
  /** In the tile: the one that is scored, or will be if no later seal is made. None while a game is off. */
  scored: boolean;
  /** "3:00 AM PST", for a screen reader. */
  at: string;
  /** Printed under the number when it is not the column's own time. */
  clock: string | null;
};

export type SealTableRow = {
  key: string;
  /** "v2m". */
  name: string;
  /** "published", "no injuries". */
  note: string;
  morning: SealCell | null;
  final: SealCell | null;
  /** In place of a final seal that is not there: "None", "Due", "Not here", or nothing for a version that seals once. */
  noFinal: string;
  /** The morning seal issued again, on a line of its own. */
  reissued: SealCell | null;
  /** "0.733"; null before the final, or when nothing was scored. */
  brier: string | null;
};

export type SealTable = { morningAt: string | null; finalAt: string | null; rows: SealTableRow[] };

const ROLES: Record<VersionRole, string> = { published: "published", testing: "in testing then", reference: "reference" };

/** What a version was for this game. One without an absence term says so in place of "reference". */
export function versionWords(role: VersionRole, rows: ReadonlyArray<SealRow | null>): string {
  const plain = rows.every((row) => !row || row.absencePoints === undefined);
  if (!plain) return ROLES[role];
  return role === "published" ? "published, no injuries" : "no injuries";
}

export function sealTable(game: DayGame, detail: GameDetail): SealTable {
  const first = detail.versions[0];
  const clock = (row: SealRow | null | undefined) => (row ? formatClockPt(row.issuedAt) : null);
  const morningAt = clock(first?.morning);
  const finalAt = clock(first?.final);
  const tipped = game.status === "in-progress" || game.status === "final";
  const over = game.status === "postponed" || game.status === "canceled";
  const rows = detail.versions.map((version): SealTableRow => {
    // Before tip a version that seals once has its only seal; one that seals twice, its final.
    const counted = over || game.finalSealUnknown ? null : (version.scored ?? version.final ?? (version.twoSeals ? null : version.morning));
    const cell = (row: SealRow | null, column: string | null): SealCell | null =>
      row
        ? {
            favorite: favoriteOf(row.homeWinProbability, game.homeId, game.awayId),
            scored: row === counted,
            at: formatTimePt(row.issuedAt),
            clock: clock(row) === column ? null : clock(row),
          }
        : null;
    return {
      key: version.modelVersion,
      name: versionShort(version.modelVersion),
      note: versionWords(version.role, [version.morning, version.reissued, version.final]),
      morning: cell(version.morning, morningAt),
      final: cell(version.final, finalAt),
      noFinal: version.final || !version.twoSeals ? "" : game.finalSealUnknown ? "Not here" : tipped || over ? "None" : "Due",
      reissued: cell(version.reissued, null),
      brier: game.finalSealUnknown ? null : (detail.results.find((result) => result.modelVersion === version.modelVersion)?.brier.toFixed(3) ?? null),
    };
  });
  return { morningAt, finalAt, rows };
}

/** Beside the heading. A game that is off has no tile to explain. */
export function sealHeadNote(table: SealTable): string {
  const tiled = table.rows.some((row) => [row.morning, row.final, row.reissued].some((cell) => cell?.scored));
  return tiled ? "Never edited. Only the number in the tile counts." : "Never edited";
}

/** The line under the table: what the figures are, or when they come. */
export function sealNote(game: DayGame, table: SealTable): string {
  const again = table.rows.some((row) => row.reissued) ? " The morning seal was reissued once a usable injury report arrived; both stay." : "";
  return `${scoreNote(game, table)}${again}`;
}

function scoreNote(game: DayGame, table: SealTable): string {
  if (game.status === "postponed") return "Not scored while the game has not been played.";
  if (game.status === "canceled") return "Not scored: the game was not played.";
  if (game.finalSealUnknown) return "These data were written before the game tipped, so its final seals may be missing here.";
  if (game.status !== "final") return "Scored when the game ends.";
  if (table.rows.some((row) => row.brier !== null)) return "Brier is the miss, squared: 0 is perfect, 0.25 is a coin flip.";
  return "No seal was scored for this game.";
}

/** One seal as the ledger has it, for the page's last section. */
export type SealRecord = {
  key: string;
  version: string;
  /** "Morning", "Final", "Only seal", "Reissued". */
  kind: string;
  at: string;
  favorite: Favorite;
  /** Expected margin for the home side. */
  margin: number;
  /** The injury report it used, as its stamp prints; null when none, or for a version without injuries. */
  reportAt: string | null;
  scored: boolean;
  policyRevision: number | null;
  ratingsHash: string;
  runId: string;
  inputsIncomplete: boolean;
};

const KINDS = { morning: "Morning", reissued: "Reissued", final: "Final" } as const;

export function sealRecords(game: DayGame, detail: GameDetail): SealRecord[] {
  return detail.versions.flatMap((version) =>
    ([["morning", version.morning], ["reissued", version.reissued], ["final", version.final]] as const).flatMap(([kind, row]) =>
      row
        ? [
            {
              key: `${version.modelVersion}-${kind}`,
              version: versionShort(version.modelVersion),
              kind: version.twoSeals ? KINDS[kind] : "Only seal",
              at: row.issuedAt,
              favorite: favoriteOf(row.homeWinProbability, game.homeId, game.awayId),
              margin: row.expectedMargin,
              reportAt: row.reportAt ?? null,
              scored: version.scored === row,
              policyRevision: sealPolicyRevision(row),
              ratingsHash: row.ratingsHash,
              runId: row.runId,
              inputsIncomplete: row.inputsIncomplete,
            },
          ]
        : [],
    ),
  );
}
