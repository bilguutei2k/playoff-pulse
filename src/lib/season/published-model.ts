// Which model the site publishes on a given ET date (docs/live/registration-v2m.md, "Publication
// as built"). Before `V2M_PUBLISH_ET_DATE` it is v2, exactly as before this file existed: the job's
// output is byte for byte what it was. From that date it is `live-2026.27-v2m`: state.json, the
// projections and season odds, team injury lists, 548 impact, expected minutes and driver points
// all come from v2m's replay. Its current absences take policy revision 4's adjustment
// (absence-adjustments.ts) exactly as v2's do: the job adjusts `engine.currentAbsences`. v2 keeps sealing every row it sealed before and becomes a reference
// beside v1.
//
// `LIVE_MODEL_VERSION` in params.ts is not changed (that file is hashed by v2m's registration and
// names v2): everything that means "v2" keeps using it, and everything that means "the published
// model" asks `publishedModelAt`.
//
// Each engine bundles the functions whose result depends on the player book, from that model's
// own module: v2's from live-injury.ts and injury-model.ts, v2m's from live-injury-v2m.ts and
// injury-model-v2m.ts (each byte for byte v2's outside their marked blocks). A v2m book must never
// be read with v2's `lostValue`, which ignores v2m's minutes rule.

import * as v2Engine from "@/lib/season/injury-model";
import * as v2mEngine from "@/lib/season/injury-model-v2m";
import * as v2Live from "@/lib/season/live-injury";
import * as v2mLive from "@/lib/season/live-injury-v2m";
import { INJURY_PARAMS, INJURY_STATUS_TABLE, INJURY_SURVIVAL, LIVE_MODEL_VERSION, LIVE_PARAMS, REFERENCE_MODEL_VERSION } from "@/lib/season/params";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import { V2M_MODEL } from "@/lib/season/params-v2m-live";
import { V2M_PUBLISH_ET_DATE, isV2mPublished } from "@/lib/season/params-v2m-publish";

export { V2M_PUBLISH_ET_DATE, isV2mPublished } from "@/lib/season/params-v2m-publish";

/**
 * The functions of a published model that read its player book. Method signatures on purpose: v2m's
 * book is v2's with more fields, so its functions fit v2's types.
 */
export interface PublishedEngine {
  replayFullStrength(...args: Parameters<typeof v2Live.replayFullStrength>): ReturnType<typeof v2Live.replayFullStrength>;
  forgetEarlierSeasonReports(...args: Parameters<typeof v2Live.forgetEarlierSeasonReports>): ReturnType<typeof v2Live.forgetEarlierSeasonReports>;
  applyLatestReport(...args: Parameters<typeof v2Live.applyLatestReport>): ReturnType<typeof v2Live.applyLatestReport>;
  seasonAvailability(...args: Parameters<typeof v2Live.seasonAvailability>): ReturnType<typeof v2Live.seasonAvailability>;
  /**
   * Who is out now, valued with this model's own `lostValue`: the list policy revision 4
   * (absence-adjustments.ts) adjusts before it is spread with `seasonAvailabilityFrom`.
   * Spreading needs no engine: `simulationAbsences` and `pendingRegularGames` read only the rows
   * and are the same code in both models' modules.
   */
  currentAbsences(...args: Parameters<typeof v2Engine.currentAbsences>): ReturnType<typeof v2Engine.currentAbsences>;
  publishAbsences(...args: Parameters<typeof v2Live.publishAbsences>): ReturnType<typeof v2Live.publishAbsences>;
  absenceDetail(...args: Parameters<typeof v2Live.absenceDetail>): ReturnType<typeof v2Live.absenceDetail>;
  nextGameAbsenceDetail(...args: Parameters<typeof v2Live.nextGameAbsenceDetail>): ReturnType<typeof v2Live.nextGameAbsenceDetail>;
  lostValue(...args: Parameters<typeof v2Engine.lostValue>): number;
  /** The minutes `lostValue` multiplies, unrounded; 0 for an unknown player. */
  expectedMinutes(book: v2Engine.PlayerBook, athleteId: string, params: v2Engine.InjuryParams): number;
}

const v2Minutes = (book: v2Engine.PlayerBook, athleteId: string): number => {
  const track = book.get(athleteId);
  return !track || track.gameWeight === 0 ? 0 : track.gameMinutes / track.gameWeight;
};

export const V2_ENGINE: PublishedEngine = {
  replayFullStrength: v2Live.replayFullStrength,
  forgetEarlierSeasonReports: v2Live.forgetEarlierSeasonReports,
  applyLatestReport: v2Live.applyLatestReport,
  seasonAvailability: v2Live.seasonAvailability,
  currentAbsences: v2Engine.currentAbsences,
  publishAbsences: v2Live.publishAbsences,
  absenceDetail: v2Live.absenceDetail,
  nextGameAbsenceDetail: v2Live.nextGameAbsenceDetail,
  lostValue: v2Engine.lostValue,
  expectedMinutes: (book, athleteId) => v2Minutes(book, athleteId),
};

export const V2M_ENGINE: PublishedEngine = {
  replayFullStrength: v2mLive.replayFullStrength,
  forgetEarlierSeasonReports: v2mLive.forgetEarlierSeasonReports,
  applyLatestReport: v2mLive.applyLatestReport,
  seasonAvailability: v2mLive.seasonAvailability,
  currentAbsences: v2mEngine.currentAbsences,
  publishAbsences: v2mLive.publishAbsences,
  absenceDetail: v2mLive.absenceDetail,
  nextGameAbsenceDetail: v2mLive.nextGameAbsenceDetail,
  lostValue: v2mEngine.lostValue,
  expectedMinutes: v2mEngine.expectedMinutesOf,
};

export type PublishedModel = {
  modelVersion: string;
  model: v2Live.InjuryModel;
  engine: PublishedEngine;
  /**
   * The versions sealing beside it, published first (state.json's additive
   * `referenceModelVersions`); null for v2, whose state carries `referenceModelVersion` alone.
   */
  referenceModelVersions: string[] | null;
};

/** v2: the published model before `V2M_PUBLISH_ET_DATE`, exactly as before. */
export const V2_PUBLISHED: PublishedModel = {
  modelVersion: LIVE_MODEL_VERSION,
  model: { params: LIVE_PARAMS, injury: INJURY_PARAMS, statusTable: INJURY_STATUS_TABLE, survival: INJURY_SURVIVAL },
  engine: V2_ENGINE,
  referenceModelVersions: null,
};

/** v2m, published from `V2M_PUBLISH_ET_DATE`; v2 and then v1 seal beside it. */
export const V2M_PUBLISHED: PublishedModel = {
  modelVersion: V2M_MODEL_VERSION,
  model: V2M_MODEL,
  engine: V2M_ENGINE,
  referenceModelVersions: [LIVE_MODEL_VERSION, REFERENCE_MODEL_VERSION],
};

/** The model published on `etDate`. */
export function publishedModelAt(etDate: string, publishDate: string | null = V2M_PUBLISH_ET_DATE): PublishedModel {
  return isV2mPublished(etDate, publishDate) ? V2M_PUBLISHED : V2_PUBLISHED;
}

/** The published model a state names, by its version (for checks and the site); v2 for any other. */
export function publishedModelOf(modelVersion: string): PublishedModel {
  return modelVersion === V2M_MODEL_VERSION ? V2M_PUBLISHED : V2_PUBLISHED;
}
