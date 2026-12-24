import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import { Tile, type TileKind } from "@/components/ui/Tile";
import { teamDisplay, teamHref } from "@/lib/view/teams";

/**
 * Matchup: the big one. Two arms, one bracket, one tile. Each arm is a team over a line filled,
 * in its color, to its chance; the bracket joins the lines to the tile, which names one side.
 *
 *   <Matchup
 *     kind="live"
 *     away={{ teamId: "11", record: "12–16", value: 66, chance: 23, color: gold }}
 *     home={{ teamId: "13", record: "22–6", value: 70, chance: 77, color: purple }}
 *     percent={77}
 *     code="LAL"
 *     caption="live estimate"
 *     headline="3rd 5:57"
 *     sub={<>Sealed before tip <Tile kind="sealed" code="LAL" percent={85} /></>}
 *   />
 *
 * It fills the width it is given: the desktop's drawing from 1024px, the phone's below, both
 * scaled to fit, so the longest names ("Timberwolves", "Trail Blazers") hold at every width.
 * Colors come from pairColors(away, home) (src/lib/view/teams.ts), so two teams in one hue
 * part. `value` is a score or a rating (then valueLabel="rating"); `lost` turns a final's loser
 * gray. Below 1024px a value takes the record's place, and headline and sub go on a line above.
 * `team` replaces an arm's linked name, for a picker (TeamPicker). `still` stops the lines'
 * easing while the reader scrubs through a game.
 */
export type MatchupSide = {
  teamId: string;
  /** "22–6". */
  record?: string | null;
  /** A score, or a rating. */
  value?: number | null;
  valueLabel?: string;
  /** Its chance in percent: the length of its line. */
  chance: number;
  color: string;
  /** The loser of a final. */
  lost?: boolean;
  /** In place of the linked name: a <TeamPicker>. */
  team?: React.ReactNode;
};

/** The two forms of a name too long for the phone's first size; both arms take the longer one's. */
function fit(names: string[]): "long" | "longest" | undefined {
  const letters = Math.max(...names.map((name) => name.length));
  return letters > 11 ? "longest" : letters > 8 ? "long" : undefined;
}

function Arm({ side }: { side: MatchupSide }) {
  const team = teamDisplay(side.teamId);
  const scored = side.value !== undefined && side.value !== null;
  return (
    <div className="v-arm" data-lost={side.lost ? "" : undefined}>
      {side.team ?? (
        <SiteLink href={teamHref(side.teamId)} className="v-arm-team">
          <span className="v-arm-logo">
            <TeamLogo teamId={side.teamId} size={56} />
          </span>
          <b>{team.shortName}</b>
        </SiteLink>
      )}
      {side.record ? <span className="v-arm-note">{side.record}</span> : null}
      {scored && side.valueLabel ? <span className="v-arm-label">{side.valueLabel}</span> : null}
      {scored ? <span className="v-arm-value">{side.value}</span> : null}
      <span aria-hidden className="v-arm-line">
        <i style={{ width: `${side.chance}%`, background: side.color }} />
      </span>
    </div>
  );
}

export function Matchup({
  kind,
  away,
  home,
  percent,
  code,
  caption,
  headline,
  sub,
  still = false,
}: {
  kind: TileKind;
  away: MatchupSide;
  home: MatchupSide;
  /** The tile's number, a whole percent. */
  percent: number | string;
  /** The side the tile names: "LAL". */
  code: string;
  /** What the number is, after the code: "live estimate", "sealed, lost", "projection". */
  caption: string;
  /** "Final", "3rd 5:57", "7:30 PM PST". */
  headline?: React.ReactNode;
  /** One gray line: the date, or the seal beside a live estimate. */
  sub?: React.ReactNode;
  still?: boolean;
}) {
  const four = [away, home].some((side) => side.team !== undefined || (side.value ?? 0) >= 1000);
  return (
    <div
      className="v-mx"
      data-kind={kind}
      data-fit={fit([teamDisplay(away.teamId).shortName, teamDisplay(home.teamId).shortName])}
      data-four={four ? "" : undefined}
      data-still={still ? "" : undefined}
    >
      <div className="v-mx-in">
        {headline || sub ? (
          <div className="v-mx-up">
            {headline ? <b>{headline}</b> : null}
            {sub ? <span className="v-mx-sub">{sub}</span> : null}
          </div>
        ) : null}
        <div className="v-mx-arms">
          <Arm side={away} />
          <Arm side={home} />
        </div>
        <span aria-hidden className="v-mx-joint" />
        <span aria-hidden className="v-mx-stem" />
        <Tile kind={kind} size="xl" percent={percent} />
        <p className="v-mx-cap">
          <b>{code}</b> {caption}
        </p>
      </div>
    </div>
  );
}
