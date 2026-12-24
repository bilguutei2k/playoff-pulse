import type { Metadata } from "next";
import { DayPage } from "@/components/live/DayPage";
import { loadDayView, todayEtDate } from "@/lib/live-data/day-loader";

export const metadata: Metadata = {
  title: "NBA games today",
  description:
    "Win probabilities for every NBA game today, with live in-game estimates and the season odds that moved. Sealed before tip, scored in public; missed seals count.",
  alternates: { canonical: "/games" },
};

/** Today's games. Other days are at /games/2026-11-08. */
export default async function TodayPage() {
  return <DayPage view={await loadDayView(todayEtDate())} />;
}
