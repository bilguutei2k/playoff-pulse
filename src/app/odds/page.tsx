import type { Metadata } from "next";
import { getLiveState, getOddsHistory, getSeasonGames } from "@/lib/live-data/published";
import { OddsView } from "./OddsView";
import { parseOddsQuery } from "./query";

export const metadata: Metadata = {
  title: "NBA playoff and title odds",
  description:
    "Playoff, conference and championship chances for all 30 NBA teams from simulated seasons, updated after games finish and as the NBA injury report changes.",
  alternates: { canonical: "/odds" },
};

export default async function OddsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [liveState, seasonGames, oddsHistory, asked] = await Promise.all([getLiveState(), getSeasonGames(), getOddsHistory(), searchParams]);
  // Read here as well as in the browser, so a shared link arrives in its state.
  const initial = parseOddsQuery(
    new URLSearchParams(Object.entries(asked).flatMap(([key, value]) => (typeof value === "string" ? [[key, value]] : []))).toString(),
  );
  return <OddsView liveState={liveState} seasonGames={seasonGames} oddsHistory={oddsHistory} initial={initial} />;
}
