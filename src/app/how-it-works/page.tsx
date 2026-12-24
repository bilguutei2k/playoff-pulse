import type { Metadata } from "next";
import injuryEvaluation from "../../../docs/live/evaluation-injury.json";
import { SiteLink } from "@/components/layout/SiteLink";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { Ticker } from "@/components/live/Ticker";
import { Figure, Figures } from "@/components/ui/Figures";
import { PageTitle } from "@/components/ui/PageTitle";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { todayEtDate } from "@/lib/live-data/day-loader";
import { getDaySeals, getGameFlows, getLiveState, getSeasonGames, getTeamInjuryLists } from "@/lib/live-data/published";
import { howInputs, howSum } from "@/lib/season/how-sum";
import { LIVE_SIMULATION_ITERATIONS } from "@/lib/season/params";
import { V2M_MODEL_VERSION } from "@/lib/season/params-v2m";
import type { LiveState, SeasonGame } from "@/lib/season/types";
import { flowFromStored } from "@/lib/view/game-flow";
import { finalDays, howDay, isWhole, parseHow, sealedExample, sumNote, type SealedExample } from "@/lib/view/how-page";
import { homeCourt } from "@/lib/view/ratings";
import { Calculation } from "./Calculation";
import { METHOD_HREF } from "./method/sections";
import { OldAnchors } from "./OldAnchors";
import { SealedInWords, SealedStory } from "./SealedStory";

export const metadata: Metadata = {
  title: "How it works",
  description:
    "One NBA forecast, added up step by step with today's ratings: home court, rest and injuries, for any two teams. Then how it is sealed and scored, what it cannot do and its known issues.",
  alternates: { canonical: "/how-it-works" },
};

/** The time of this response: a game past its tip is not one to forecast. */
const renderTime = () => new Date().toISOString();

/** How many days of finals to look through for one with a morning and a final seal. */
const DAYS_BACK = 7;

/** The newest day's most surprising final; an older day's if only that one has both seals. */
async function findExample(games: readonly SeasonGame[], state: LiveState): Promise<SealedExample | null> {
  let first: SealedExample | null = null;
  for (const etDate of finalDays(games, DAYS_BACK)) {
    const finals = games.filter((game) => game.etDate === etDate);
    const example = sealedExample(finals, await getDaySeals(etDate), state.modelVersion);
    if (isWhole(example)) return example;
    first ??= example;
  }
  return first;
}

function Rows({ rows }: { rows: ReadonlyArray<readonly [string, string]> }) {
  return (
    <dl className="hw-rows">
      {rows.map(([term, text]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function HowItWorksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [state, games, lists, params] = await Promise.all([getLiveState(), getSeasonGames(), getTeamInjuryLists(), searchParams]);
  const ratings = state.teamOrder.map((teamId, index) => ({ teamId, rating: state.ratings.mean[index] }));
  const day = howDay(games, state.slateEtDate, ratings, renderTime());
  const query = Object.entries(params).flatMap(([key, value]) => (value === undefined ? [] : [[key, Array.isArray(value) ? value[0] : value]]));
  const inputs = howInputs(state, day.tired, lists?.teams);
  const { spread } = howSum(inputs, parseHow("", day.opens));
  const example = await findExample(games, state);
  const stored = example ? (await getGameFlows(example.etDate))?.[example.gameId] : null;
  const home = homeCourt(state);
  const { games: tested, reportedOnly } = injuryEvaluation;
  const v2mPublished = state.modelVersion === V2M_MODEL_VERSION;

  return (
    <>
      <Ticker />
      <PageStamp generatedAt={state.generatedAt} />
      <OldAnchors />
      <main>
        <div className="pp-container">
          <PageTitle
            title="How it works"
            note={
              <>
                The whole calculation, with today&apos;s ratings. Pick any two teams, or turn a step off
                <span className="hw-wide"> to see what it does</span>.
              </>
            }
          />
        </div>
        <Calculation inputs={inputs} initial={parseHow(new URLSearchParams(query).toString(), day.opens)} opens={day.opens} night={day.night} />
        <div className="pp-container">
          <p className="v-note hw-calc-note">{sumNote(day.etDate)}</p>
          {example ? (
            <SealedStory example={example} flow={stored ? flowFromStored(stored, example.scored) : null} today={todayEtDate()} />
          ) : (
            <SealedInWords />
          )}

          <div className="v-duo v-sec">
            <section aria-labelledby="inputs-title">
              <SectionHead id="inputs-title" title="What goes in" right={<TextLink href={METHOD_HREF}>Full method</TextLink>} />
              <Rows
                rows={[
                  ["Ratings", `Every final score since 2004, in points. A blowout counts up to ${state.params.marginCap}.`],
                  ["Home court", `${home ? `${home.points.toFixed(1)} points this season. ` : ""}It moves slowly.`],
                  ["Rest", `${state.params.b2b} points against a team on its second night in a row.`],
                  ["Injuries", "The NBA report and box scores, a value for each player, weighted by status."],
                  ["Luck", `548 allows for about ${Math.round(spread)} points either side. That turns a margin into a chance.`],
                  ["Season odds", `The same ratings, played out ${LIVE_SIMULATION_ITERATIONS.toLocaleString("en-US")} times.`],
                ]}
              />
            </section>
            <section aria-labelledby="cannot-title">
              <SectionHead id="cannot-title" title="What it cannot do" />
              <ul className="hw-cannot">
                <li>Foresee injuries or rest days</li>
                <li>Shift minutes to teammates or read matchups</li>
                <li>See off-season moves before games are played</li>
                <li>Value one player exactly</li>
              </ul>
            </section>
          </div>

          <div className="v-duo v-sec">
            <section aria-labelledby="issues-title">
              <SectionHead id="issues-title" title="Known issues" />
              <Rows
                rows={[
                  ["Playoff absences", "A player still expected out in April costs his team every simulated playoff game."],
                  ["Players who left", "Someone counted out from box scores can stay counted after he leaves the team or the rotation."],
                  ["Return dates", "The table always assumes one more missed game."],
                ]}
              />
              <p className="v-note">
                Found by an independent review in November. A fix changes the forecasts, so they stay until a new version
                {v2mPublished ? "; the current one changed only how minutes are counted" : null}.{" "}
                <SiteLink href={`${METHOD_HREF}#known-issues`}>More on each</SiteLink>
              </p>
            </section>
            <section aria-labelledby="tested-title">
              <SectionHead id="tested-title" title="How it tested" />
              <div className="hw-tested">
                <Figures columns={2} phoneColumns={2}>
                  <Figure value={reportedOnly.overall.injury.brier.toFixed(3)} label="Brier with injuries" />
                  <Figure value={reportedOnly.overall.plain.brier.toFixed(3)} label="Without" />
                </Figures>
              </div>
              <p className="v-note">
                {tested.toLocaleString("en-US")} games in 2024–25 and 2025–26, by the first model to count injuries. Lower is
                better, 0.25 is a coin flip. Two seasons are thin, and both had been seen when the model&apos;s form was chosen.
                The test covers the seal an hour before tip, not the rules added since. The market stayed ahead on the games
                with a stored line, and no claim is made against it. The sealed <SiteLink href="/record">record</SiteLink> is the
                real test. <SiteLink href={`${METHOD_HREF}#shortfalls`}>Where it fell short</SiteLink>
              </p>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
