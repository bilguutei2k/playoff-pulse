import { CLASSIC_SOURCE } from "@/lib/elo/classic";

/** Whose formula and starting ratings Classic Elo has, and the licence: printed wherever the site shows or explains it. */
export function ClassicEloCredit() {
  return (
    <>
      The formula and the <span className="whitespace-nowrap">2014-15</span> starting ratings are FiveThirtyEight&apos;s (
      <a href={CLASSIC_SOURCE.page} className="pp-link" rel="noreferrer">
        NBA Elo data
      </a>
      ,{" "}
      <a href={CLASSIC_SOURCE.licenceUrl} className="pp-link whitespace-nowrap" rel="noreferrer">
        {CLASSIC_SOURCE.licence}
      </a>
      ); 548 has continued them with its own stored results. FiveThirtyEight is not involved with 548.
    </>
  );
}
