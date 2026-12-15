// verify:live's checks of policy revision 4 (src/lib/season/absence-adjustments.ts): the
// rules on a synthetic case, the frozen list's form, the adjustment on the published model's
// own engine (v2's before V2M_PUBLISH_ET_DATE, v2m's from it), and the published state and
// team injury lists against the list and the stored box scores.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  adjustAbsences,
  lastAppearances,
  latestListings,
  MAX_POSTSEASON_GAMES,
  NOT_EXPECTED_BACK,
  notExpectedBackProblems,
  seasonAvailabilityFrom,
  labelPublishedAbsences,
  type NotExpectedBack,
} from "../../src/lib/season/absence-adjustments";
import type { StoredBoxScores, StoredLine } from "../../src/lib/season/box-scores";
import type { CurrentAbsence, ReportPoint } from "../../src/lib/season/injury-model";
import { pendingRegularGames } from "../../src/lib/season/live-injury";
import { policyRevisionAt } from "../../src/lib/season/policy-revisions";
import type { PublishedModel } from "../../src/lib/season/published-model";
import type { TeamInjuriesFile } from "../../src/lib/season/projections";
import { SEASON_TEAMS } from "../../src/lib/season/teams";
import type { LiveState, SeasonGame } from "../../src/lib/season/types";

/** The revision that brings the adjustment in. */
export const ABSENCE_ADJUSTMENT_REVISION = 4;

/** The rules on a synthetic case, and the frozen list's form. */
export function checkAbsenceAdjustmentInvariants(): void {
  assert.deepEqual(notExpectedBackProblems(NOT_EXPECTED_BACK), [], "The not-expected-back list must be well formed.");
  assert.ok(Object.isFrozen(NOT_EXPECTED_BACK) && NOT_EXPECTED_BACK.every(Object.isFrozen), "The not-expected-back list must be frozen.");

  const [A, B, C] = SEASON_TEAMS.map((team) => team.id);
  const row = (teamId: string, athleteId: string, expectedGames = 3): CurrentAbsence => ({
    teamId,
    athleteId,
    points: 2,
    gamesMissed: 4,
    class: "short",
    expectedGames,
  });
  const list: NotExpectedBack[] = [
    { athleteId: "away", teamId: A, since: "2026-11-06", label: "Stepped away · not expected back" },
    { athleteId: "back", teamId: A, since: "2026-11-06", label: "Back already" },
    { athleteId: "nowhere", teamId: B, since: "2026-11-06", label: "Not an absence" },
  ];
  const current = [row(A, "away"), row(A, "back"), row(A, "moved"), row(B, "moved", 2), row(A, "both"), row(C, "both"), row(C, "plain")];
  const frozenCopy = JSON.stringify(current);
  const pending = { ...pendingRegularGames([]), [A]: 5, [B]: 5, [C]: 5 };
  const point = (at: string, rows: Array<[string, string | null]>): ReportPoint => ({
    at,
    notSubmitted: [],
    rows: rows.map(([teamId, athleteId]) => ({ teamId, athleteId, status: "O", reason: "" })),
  });

  // A player's listing is the latest report naming him since his last box score, and a later report that
  // leaves him off does not clear it: a team's newest report only covers that team's next game.
  const listings = latestListings(
    [
      point("2026-12-01T17:30", [[A, "moved"], [A, "stale"]]),
      point("2026-12-03T17:30", [[A, "away"], [A, "both"], [B, "moved"], [C, "both"], [C, null]]),
      null,
      point("2026-12-05T17:30", [[B, "other"]]),
      point("2026-12-06T17:30", [[B, "returned"]]),
      point("2026-12-08T17:30", [[C, "returned"]]),
    ],
    new Map([
      ["stale", "2026-12-02"],
      ["returned", "2026-12-06"],
    ]),
  );
  assert.deepEqual(listings.get("moved"), { at: "2026-12-03T17:30", teamIds: [B] }, "A later listing by another team replaces the old one.");
  assert.deepEqual(listings.get("both")?.teamIds, [A, C], "Two teams on the same report both list him, in league order.");
  assert.equal(listings.get("stale"), undefined, "A listing from before his last box score is ignored.");
  assert.deepEqual(listings.get("returned"), { at: "2026-12-08T17:30", teamIds: [C] }, "A listing on his last box score's ET date is ignored; a later one counts.");
  assert.deepEqual([...listings.keys()].sort(), ["away", "both", "moved", "other", "returned"], "Unmatched rows are not listings.");

  const adjusted = adjustAbsences(current, {
    listings,
    pending,
    lastAppearance: new Map([
      ["away", "2026-11-06"],
      ["back", "2026-11-20"],
    ]),
    notExpectedBack: list,
  });
  assert.equal(JSON.stringify(current), frozenCopy, "The adjustment must not change its input.");
  const ids = adjusted.current.map((absence) => `${absence.teamId}:${absence.athleteId}`);
  assert.ok(!ids.includes(`${A}:moved`), "A player another team's report lists is no longer his old team's absence.");
  assert.ok(ids.includes(`${B}:moved`), "The team whose report lists him keeps him.");
  assert.ok(ids.includes(`${A}:both`) && ids.includes(`${C}:both`), "A player both teams list stays with both.");
  assert.ok(ids.includes(`${C}:plain`), "Everyone else is kept.");
  assert.deepEqual(adjusted.moved, [{ teamId: A, athleteId: "moved", listedBy: [B] }], "The moved player is reported.");
  // "away" played on his `since` date, not after it: the entry applies. "back" played after it: lapsed.
  assert.deepEqual(adjusted.applied.map((entry) => entry.athleteId), ["away"], "An entry applies while he has not played since.");
  assert.deepEqual(adjusted.lapsed.map((entry) => [entry.athleteId, entry.appearedEtDate]), [["back", "2026-11-20"]], "An entry lapses once he plays after its date.");
  assert.deepEqual(adjusted.idle.map((entry) => entry.athleteId), ["nowhere"], "An entry with no absence to apply to is idle.");
  const away = adjusted.current.find((absence) => absence.athleteId === "away");
  assert.equal(away?.expectedGames, 5 + MAX_POSTSEASON_GAMES, "A not-expected-back player is expected out for every remaining game.");
  assert.equal(adjusted.current.find((absence) => absence.athleteId === "back")?.expectedGames, 3, "A lapsed entry leaves the return table's estimate.");

  // In the season simulation he costs every regular-season game and the postseason in full.
  const games: SeasonGame[] = Array.from({ length: 5 }, (_, index) => ({
    id: `adjust-${index}`,
    season: 2027,
    kind: "regular",
    tipUtc: `2026-12-${String(10 + index).padStart(2, "0")}T23:30Z`,
    etDate: `2026-12-${String(10 + index).padStart(2, "0")}`,
    homeId: A,
    awayId: index % 2 === 0 ? B : C,
    neutral: false,
    status: "scheduled",
    homeScore: null,
    awayScore: null,
  }));
  const only = adjustAbsences([row(A, "away")], { listings: new Map(), pending: pendingRegularGames(games), lastAppearance: new Map(), notExpectedBack: list });
  const spread = seasonAvailabilityFrom(only.current, games);
  assert.deepEqual(spread.simulation.regular[A], [2, 2, 2, 2, 2], "A not-expected-back player costs every pending game.");
  assert.equal(spread.simulation.postseason[A], 2, "A not-expected-back player costs every postseason game.");
  assert.equal(spread.absencePoints[A], 2, "His team's next game is charged in full.");
  const plain = seasonAvailabilityFrom([row(A, "away")], games);
  assert.deepEqual(plain.simulation.regular[A], [2, 2, 2, 0, 0], "Without the entry the return table's estimate stands.");
  assert.equal(plain.simulation.postseason[A], 0, "Without the entry he is back for the postseason.");

  // Box-score appearances are read from final games only, latest ET date per player.
  const appearances = lastAppearances(
    [
      { ...games[0], status: "final", homeScore: 100, awayScore: 90 },
      { ...games[1], status: "final", homeScore: 100, awayScore: 90 },
      games[2],
    ],
    (gameId) =>
      gameId === games[2].id
        ? { [A]: [["late", 30, 10]] }
        : gameId === games[0].id
          ? { [A]: [["seen", 30, 10]], [B]: [["other", 10, 1]] }
          : { [A]: [["seen", 30, 10]] },
  );
  assert.deepEqual(Object.fromEntries(appearances), { seen: games[1].etDate, other: games[0].etDate }, "Appearances come from final box scores.");
}

/**
 * A synthetic season for the published engine's adjustment: A's star missed A's last two games
 * (a not-expected-back candidate), B's mover missed B's last two and is then listed by C, and
 * B's other player missed B's last three. Five games of A, B and C are still to come.
 */
export function engineAdjustmentSeason(): {
  games: SeasonGame[];
  source: { boxScores: (gameId: string) => Record<string, StoredLine[]> | undefined; availability: () => null };
  teams: { A: string; B: string; C: string };
  star: string;
  mover: string;
  other: string;
  listedByC: ReportPoint;
} {
  const [A, B, C] = SEASON_TEAMS.map((team) => team.id);
  const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n)).toISOString().slice(0, 10);
  const star = `${A}-star`;
  const mover = `${B}-mover`;
  const other = `${B}-other`;
  const games: SeasonGame[] = [];
  const box = new Map<string, Record<string, StoredLine[]>>();
  for (let n = 0; n < 12; n += 1) {
    const id = `engine-adjust-${n}`;
    games.push({ id, season: 2027, kind: "regular", tipUtc: `${day(n)}T23:30Z`, etDate: day(n), homeId: A, awayId: B, neutral: false, status: "final", homeScore: 106, awayScore: 100 });
    box.set(id, {
      [A]: [...(n < 10 ? [[star, 34, 24] as StoredLine] : []), [`${A}-wing`, 30, 12]],
      [B]: [...(n < 10 ? [[mover, 33, 21] as StoredLine] : []), ...(n < 9 ? [[other, 28, 15] as StoredLine] : []), [`${B}-bench`, 24, 8]],
    });
  }
  for (let n = 12; n < 17; n += 1) {
    const [homeId, awayId] = n % 3 === 0 ? [A, B] : n % 3 === 1 ? [C, A] : [B, C];
    games.push({ id: `engine-adjust-${n}`, season: 2027, kind: "regular", tipUtc: `${day(n)}T23:30Z`, etDate: day(n), homeId, awayId, neutral: false, status: "scheduled", homeScore: null, awayScore: null });
  }
  const listedByC: ReportPoint = { at: `${day(12)}T12:00`, notSubmitted: [], rows: [{ teamId: C, athleteId: mover, status: "O", reason: "Injury/Illness - Knee" }] };
  return { games, source: { boxScores: (gameId) => box.get(gameId), availability: () => null }, teams: { A, B, C }, star, mover, other, listedByC };
}

/**
 * Policy revision 4 on a published model's own engine, as the job applies it: the engine's
 * current absences (valued with its own `lostValue`), adjusted, then spread by
 * `seasonAvailabilityFrom`. With nothing to apply, the result is the engine's own
 * `seasonAvailability`; with an entry, the player is charged for every remaining game and
 * labeled; a player another team lists is off his old team.
 */
export function checkEngineAbsenceAdjustment(published: Pick<PublishedModel, "modelVersion" | "model" | "engine">): void {
  const { engine, model, modelVersion } = published;
  const { games, source, teams, star, mover, other, listedByC } = engineAdjustmentSeason();
  const { tracker } = engine.replayFullStrength(games, model, source);
  const lastAppearance = lastAppearances(games, source.boxScores);
  const pending = pendingRegularGames(games);
  const current = engine.currentAbsences(tracker, model.injury, model.survival);
  const name = `${modelVersion}:`;
  for (const absence of current) {
    assert.ok(
      Math.abs(absence.points - model.injury.beta * engine.lostValue(tracker.book, absence.athleteId, model.injury)) < 1e-12,
      `${name} a current absence must be valued with the published model's own lostValue.`,
    );
  }
  const ids = (list: readonly { teamId: string; athleteId: string }[]) => list.map((row) => `${row.teamId}:${row.athleteId}`).sort();
  assert.deepEqual(ids(current), ids([{ teamId: teams.A, athleteId: star }, { teamId: teams.B, athleteId: mover }, { teamId: teams.B, athleteId: other }]), `${name} the synthetic season's absences.`);

  const nothing = adjustAbsences(current, { listings: latestListings([], lastAppearance), pending, lastAppearance, notExpectedBack: [] });
  assert.deepEqual([nothing.applied, nothing.moved], [[], []], `${name} nothing applies without an entry or a listing.`);
  assert.deepEqual(
    seasonAvailabilityFrom(nothing.current, games),
    engine.seasonAvailability(tracker, model, games),
    `${name} with nothing to apply, the adjusted spread must be the engine's own seasonAvailability.`,
  );

  const entry: NotExpectedBack = { athleteId: star, teamId: teams.A, since: games[9].etDate, label: "Check · not expected back" };
  const adjusted = adjustAbsences(current, { listings: latestListings([listedByC], lastAppearance), pending, lastAppearance, notExpectedBack: [entry] });
  assert.deepEqual(adjusted.applied, [entry], `${name} the entry applies.`);
  assert.deepEqual(adjusted.moved, [{ teamId: teams.B, athleteId: mover, listedBy: [teams.C] }], `${name} the mover is off his old team.`);
  const charged = adjusted.current.find((row) => row.athleteId === star);
  assert.equal(charged?.expectedGames, pending[teams.A] + MAX_POSTSEASON_GAMES, `${name} a not-expected-back player is charged for every remaining game.`);
  const spread = seasonAvailabilityFrom(adjusted.current, games);
  const starPoints = charged?.points ?? 0;
  assert.ok(spread.simulation.regular[teams.A].every((points) => Math.abs(points - starPoints) < 1e-12), `${name} he costs every pending game in full.`);
  assert.ok(Math.abs(spread.simulation.postseason[teams.A] - starPoints) < 1e-12, `${name} he costs the postseason in full.`);
  const labeled = labelPublishedAbsences(engine.publishAbsences(adjusted.current, tracker, (id) => id), adjusted.applied);
  assert.deepEqual(labeled.find((row) => row.athleteId === star)?.notExpectedBack, { since: entry.since, label: entry.label }, `${name} his published absence carries the label.`);
  assert.ok(!labeled.some((row) => row.athleteId === mover), `${name} the mover is not a published absence of his old team.`);
  assert.ok(labeled.some((row) => row.teamId === teams.B && row.athleteId === other), `${name} his old team keeps its other absences.`);
}

/**
 * The published state and team injury lists against the list and the stored box scores. A
 * labeled row must be a list entry for its team, charged to the end; once the state is
 * written under revision 4, an entry in force whose player is a published absence of his
 * team must carry its label.
 */
export function checkPublishedAbsenceAdjustments(
  state: LiveState,
  games: readonly SeasonGame[],
  lists: TeamInjuriesFile | null,
  season: number,
): void {
  const entryFor = (teamId: string, athleteId: string | null) =>
    NOT_EXPECTED_BACK.find((entry) => entry.teamId === teamId && entry.athleteId === athleteId);
  const pending = pendingRegularGames(games);
  for (const absence of state.absences) {
    if (!absence.notExpectedBack) continue;
    const entry = entryFor(absence.teamId, absence.athleteId);
    assert.ok(entry, `${absence.name}: labeled not expected back without a list entry for team ${absence.teamId}.`);
    assert.deepEqual(absence.notExpectedBack, { since: entry.since, label: entry.label }, `${absence.name}: label differs from the list.`);
    assert.equal(absence.expectedGames, pending[absence.teamId] + MAX_POSTSEASON_GAMES, `${absence.name}: not charged for every remaining game.`);
  }
  for (const team of lists?.teams ?? []) {
    for (const row of team.rows) {
      if (!row.notExpectedBack) continue;
      const entry = entryFor(team.teamId, row.athleteId);
      assert.ok(entry, `${row.name}: team list labels him without a list entry for team ${team.teamId}.`);
      assert.deepEqual(row.notExpectedBack, { since: entry.since, label: entry.label }, `${row.name}: team list label differs from the list.`);
      assert.ok(
        state.absences.some((absence) => absence.teamId === team.teamId && absence.athleteId === row.athleteId && absence.notExpectedBack),
        `${row.name}: labeled on the team list but not in the state's absences.`,
      );
    }
  }
  if (policyRevisionAt(state.generatedAt) < ABSENCE_ADJUSTMENT_REVISION) return;
  const boxFile = path.join(process.cwd(), "data/live/boxscores", `${season}.json`);
  const box: StoredBoxScores | null = fs.existsSync(boxFile) ? (JSON.parse(fs.readFileSync(boxFile, "utf-8")) as StoredBoxScores) : null;
  const appeared = lastAppearances(games, (gameId) => box?.games[gameId]);
  for (const entry of NOT_EXPECTED_BACK) {
    const seen = appeared.get(entry.athleteId);
    if (seen !== undefined && seen > entry.since) continue;
    const absence = state.absences.find((row) => row.teamId === entry.teamId && row.athleteId === entry.athleteId);
    if (absence) assert.ok(absence.notExpectedBack, `${absence.name}: on the not-expected-back list but published without it.`);
  }
}
