// When `live-2026.27-v2m` becomes the published model (docs/live/registration-v2m.md, "Publication
// as built"). Kept apart from published-model.ts, which bundles the engines, so that pages can
// read the date without them.

/**
 * The first ET date on which v2m is the published model, or null while it is not to be published.
 * Provisional (2026-12-15: two full v2m shadow slates after the earliest merge of the shadow
 * wiring). The lead moves it by a commit if the merge slips; never set it to a date the job has
 * already published, which would restate a published day.
 */
export const V2M_PUBLISH_ET_DATE: string | null = "2026-12-15";

/** Whether v2m is the published model on `etDate`. */
export function isV2mPublished(etDate: string, publishDate: string | null = V2M_PUBLISH_ET_DATE): boolean {
  return publishDate !== null && etDate >= publishDate;
}

/**
 * The versions sealing beside the published one, published first: the state's additive
 * `referenceModelVersions` when it has them (once v2m is published, `[v2, v1]`), else its one
 * `referenceModelVersion` unless that is the published model itself.
 */
export function referenceVersionsOf(state: { modelVersion: string; referenceModelVersion: string; referenceModelVersions?: readonly string[] }): string[] {
  if (state.referenceModelVersions) return [...state.referenceModelVersions];
  return state.referenceModelVersion !== state.modelVersion ? [state.referenceModelVersion] : [];
}
