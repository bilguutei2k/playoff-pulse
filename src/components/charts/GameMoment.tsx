"use client";

/**
 * One moment of a game, shared by its chart and the scoreboard above it.
 *
 *   <GameMomentProvider key={game.id} className="...">
 *     ... server-rendered scoreboard with <MomentValue>, <MomentLeader>, <MomentWidth> in it ...
 *     <GameFlowChart flow={flow} ... />
 *   </GameMomentProvider>
 *
 * Point at the chart and the scoreboard shows that moment; let go and it shows the game again.
 * The resting content is what the server printed, so nothing changes when the script arrives.
 * The provider's element carries `data-pointing` meanwhile: style with it, or use the classes
 * `v-at-rest` and `v-while-pointing`.
 */
import { createContext, useContext, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { GameMoment } from "@/lib/view/charts/moment";

type Shared = { moment: GameMoment | null; setMoment: (moment: GameMoment | null) => void };
const MomentContext = createContext<Shared | null>(null);

export function GameMomentProvider({ children, className }: { children: ReactNode; className?: string }) {
  const [moment, setMoment] = useState<GameMoment | null>(null);
  const shared = useMemo(() => ({ moment, setMoment }), [moment]);
  return (
    <MomentContext.Provider value={shared}>
      <div className={className} data-moment="" data-pointing={moment ? "" : undefined}>
        {children}
      </div>
    </MomentContext.Provider>
  );
}

/** For the chart: the shared moment, or one of its own when nothing around it shares. */
export function useMomentState(): [GameMoment | null, (moment: GameMoment | null) => void] {
  const shared = useContext(MomentContext);
  const [own, setOwn] = useState<GameMoment | null>(null);
  return shared ? [shared.moment, shared.setMoment] : [own, setOwn];
}

/** The moment pointed at, or null while nobody points. */
export function useGameMoment(): GameMoment | null {
  return useContext(MomentContext)?.moment ?? null;
}

const VALUES = {
  clock: (moment: GameMoment) => moment.clock,
  "away-score": (moment: GameMoment) => moment.away,
  "home-score": (moment: GameMoment) => moment.home,
  "away-percent": (moment: GameMoment) => moment.awayPercent,
  "home-percent": (moment: GameMoment) => moment.homePercent,
  "leader-percent": (moment: GameMoment) => Math.max(moment.awayPercent, moment.homePercent),
} as const;

/** One value of the moment pointed at; `children` is what stands there at rest. Plain numbers, without a percent sign. */
export function MomentValue({ show, children }: { show: keyof typeof VALUES; children: ReactNode }) {
  const moment = useGameMoment();
  return <>{moment ? VALUES[show](moment) : children}</>;
}

/** `away` or `home`, whichever was ahead in chance at the moment pointed at; `children` at rest. */
export function MomentLeader({ away, home, children }: { away: ReactNode; home: ReactNode; children: ReactNode }) {
  const moment = useGameMoment();
  if (!moment) return <>{children}</>;
  return <>{moment.homePercent >= moment.awayPercent ? home : away}</>;
}

/** A bar as wide as a side's chance: `rest` percent of its track, or the moment's. */
export function MomentWidth({ side, rest, className, style }: { side: "away" | "home"; rest: number; className?: string; style?: CSSProperties }) {
  const moment = useGameMoment();
  const percent = moment ? (side === "home" ? moment.homePercent : moment.awayPercent) : rest;
  return <i className={className} style={{ ...style, width: `${percent}%` }} />;
}
