"use client";

import { useCallback, useState } from "react";
import { Hill } from "@/components/charts/Hill";
import { HillSteps } from "@/components/charts/HillSteps";
import { useQueryState } from "@/components/live/useQueryState";
import { Matchup } from "@/components/ui/Matchup";
import { Switch } from "@/components/ui/Switch";
import { TeamPicker } from "@/components/ui/TeamPicker";
import { eloRounded } from "@/lib/elo/scale";
import { howSum, shownPoints, type HowChoice, type HowInputs, type HowStep } from "@/lib/season/how-sum";
import { teamIndex } from "@/lib/season/teams";
import { splitPercents } from "@/lib/view/card";
import { byText } from "@/lib/view/charts/hill";
import { chartPair } from "@/lib/view/charts/team";
import { parseHow, pickTeam, serializeHow, STEP_NAMES, stepNote, tileSide, wherePlayed, type HowDay } from "@/lib/view/how-page";
import { pairColors, teamDisplay } from "@/lib/view/teams";

const STEPS: HowStep[] = ["ratings", "court", "rest", "injuries"];

/**
 * The calculation, for any two teams: pick them, swap them, turn a step off, and the steps, the
 * hill and the chance follow. The sum is `howSum` (src/lib/season/how-sum.ts), the model's own;
 * the words are in src/lib/view/how-page.ts. The teams and the switches live in the address, and
 * the server prints the same state, so a link shows the same picture without a script.
 */
export function Calculation({ inputs, initial, opens, night }: { inputs: HowInputs; initial: HowChoice; opens: HowDay["opens"]; night: HowDay["night"] }) {
  const { awayId: opensAway, homeId: opensHome } = opens;
  const parse = useCallback((search: string) => parseHow(search, { awayId: opensAway, homeId: opensHome }), [opensAway, opensHome]);
  const [choice, write] = useQueryState(initial, parse, serializeHow);
  const [touched, setTouched] = useState(false);
  // One entry in the history however much is tried: Back leaves the page.
  const change = (next: HowChoice) => {
    setTouched(true);
    write(next, "replace");
  };

  const { awayId, homeId } = choice;
  const sum = howSum(inputs, choice);
  const shown = shownPoints(sum, inputs, choice);
  const percents = splitPercents(sum.homeWinProbability);
  const tile = tileSide(sum, choice);
  const [awayColor, homeColor] = pairColors(awayId, homeId);
  const side = (key: "awayId" | "homeId", label: string, chance: number, color: string) => ({
    teamId: choice[key],
    value: eloRounded(inputs.mean[teamIndex(choice[key])]),
    valueLabel: "rating",
    chance,
    color,
    team: <TeamPicker label={label} value={choice[key]} onPick={(teamId) => change(pickTeam(choice, key, teamId))} />,
  });

  return (
    <section aria-label="The calculation" className="hw-calc">
      <div className="pp-container">
        <Matchup
          kind="projected"
          percent={tile.percent}
          code={tile.code}
          caption="projection"
          headline={wherePlayed(choice)}
          sub={
            <button type="button" className="v-link" onClick={() => change({ ...choice, awayId: homeId, homeId: awayId })}>
              Swap sides
            </button>
          }
          away={side("awayId", "Visitors", percents.away, awayColor)}
          home={side("homeId", "Home team", percents.home, homeColor)}
        />
      </div>
      <p role="status" className="sr-only">
        {touched
          ? `${byText(sum.expectedMargin, chartPair(awayId, homeId))}: ${teamDisplay(awayId).shortName} ${percents.away}%, ${teamDisplay(homeId).shortName} ${percents.home}%.`
          : ""}
      </p>
      <div className="hw-steps">
        <HillSteps
          awayId={awayId}
          homeId={homeId}
          slide
          steps={STEPS.map((step) => {
            const words = (
              <span className="hw-step-words">
                <b>{STEP_NAMES[step]}</b> <span>{stepNote(step, choice, inputs, night)}</span>
              </span>
            );
            return {
              key: step,
              points: shown[step],
              off: step !== "ratings" && !choice[step],
              label: (
                <div className="hw-step">
                  {step === "ratings" ? (
                    words
                  ) : (
                    <Switch on={choice[step]} onChange={(on) => change({ ...choice, [step]: on })}>
                      {words}
                    </Switch>
                  )}
                </div>
              ),
            };
          })}
        />
      </div>
      <Hill awayId={awayId} homeId={homeId} expectedMargin={sum.expectedMargin} spread={sum.spread} percents={percents} size="calculation" bracket slide />
    </section>
  );
}
