import { TeamLogo } from "@/components/live/TeamLogo";
import { Key } from "@/components/ui/Key";
import { Note } from "@/components/ui/Note";
import { OpenRow } from "@/components/ui/OpenRow";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { PILLAR_KEYS, PILLAR_NAMES, type Card, type PageData } from "@/lib/rankings/page-data";
import { formatLongDay } from "@/lib/utils/dates";
import { teamDisplay, teamHref } from "@/lib/view/teams";
import pageJson from "../../../data/rankings/2026-12/page.json";
import { Headshot } from "./PlayerCard";
import { PILLAR_SHADES, fixed, poolPlace, scoreSum } from "./format";

const data = pageJson as unknown as PageData;

/** The four pillars end to end, each its points: what a player has over the 50 everyone starts at, out of the 50 above it. */
function Stack({ card }: { card: Card }) {
  return (
    <span aria-hidden className="rk-stack">
      {PILLAR_KEYS.map((key) => (
        <i key={key} style={{ width: `${Math.max(0, card.arithmetic.pillars[key]) * 2}%`, background: PILLAR_SHADES[key] }} />
      ))}
    </span>
  );
}

/** What a row opens to: his paragraph and the arithmetic, in the words and numbers of his card on /top-20. */
function Panel({ card }: { card: Card }) {
  return (
    <div className="rk-panel">
      <div className="rk-panel-photo">
        <Headshot src={card.headshot} name={card.name} initials={card.initials} width={96} />
      </div>
      <div className="rk-panel-words">
        {card.commentary ? (
          <>
            <p>{card.commentary.body}</p>
            <p className="v-gray">{card.commentary.why}</p>
          </>
        ) : null}
        <p className="rk-panel-links">
          <TextLink href={`/top-20#rank-${card.rank}`}>Full card</TextLink>
          <TextLink href={`/players/${card.athleteId}`}>His season</TextLink>
          <TextLink href={teamHref(card.teamId)}>{teamDisplay(card.teamId).shortName}</TextLink>
        </p>
      </div>
      <div className="rk-panel-sum">
        <Stack card={card} />
        <dl>
          {PILLAR_KEYS.map((key) => (
            <div key={key}>
              <dt>
                <i aria-hidden style={{ background: PILLAR_SHADES[key] }} />
                {PILLAR_NAMES[key]}
              </dt>
              <dd className="rk-points">{fixed(card.arithmetic.pillars[key])}</dd>
              <dd>{card.pillarRanks[key] === null ? "outside the pool" : poolPlace(card.pillarRanks[key], card.poolSize)}</dd>
            </div>
          ))}
        </dl>
        <p>{scoreSum(card)}</p>
      </div>
    </div>
  );
}

/**
 * The 548 Top 20 as a section of /rankings: the 20 in order, each row opening to his paragraph
 * and the arithmetic, and a link to the full article. The same frozen page.json as that page.
 * It lives beside the page so tests/top20-claims.test.ts and top20-page.test.ts read it too.
 */
export function TopTwentySection({ id }: { id: string }) {
  const [month] = data.editionLabel.split(" ");
  const through = formatLongDay(data.throughEtDate).split(", ")[1];
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="v-sec rk-top">
      <SectionHead
        id={`${id}-title`}
        title="The 548 Top 20"
        right={
          <>
            <div className="v-wide">
              <Key items={PILLAR_KEYS.map((key) => ({ mark: { color: PILLAR_SHADES[key] }, label: PILLAR_NAMES[key] }))} />
            </div>
            <span className="v-narrow">
              <TextLink href="/top-20">Full article</TextLink>
            </span>
          </>
        }
      />
      <div className="rk-lede">
        <p>
          <b>Who would you most want for a playoff series?</b> <span className="v-gray">{month}, at full health. An editorial ranking, not a forecast.</span>
        </p>
        <span className="v-wide">
          <TextLink href="/top-20">Full article</TextLink>
        </span>
      </div>
      <ol>
        {data.cards.map((card) => (
          <li key={card.athleteId}>
            <OpenRow
              group="top-20"
              summary={
                <span className="rk-player">
                  <b className="rk-rank">{card.rank}</b>
                  <span className="rk-player-logo">
                    <TeamLogo teamId={card.teamId} size={44} />
                  </span>
                  <span className="rk-player-name">
                    <span>
                      <b>{card.name}</b> <span className="rk-code">{card.team}</span>
                    </span>
                    {card.commentary ? <span className="rk-kicker">{card.commentary.kicker}</span> : null}
                  </span>
                  <Stack card={card} />
                  <b className="rk-score">
                    <span className="sr-only">Score </span>
                    {Math.round(card.score)}
                  </b>
                </span>
              }
            >
              <Panel card={card} />
            </OpenRow>
          </li>
        ))}
      </ol>
      <div className="rk-note">
        <Note>
          Everyone starts at 50; the bar is what four pillars add. The 548 score is one input among several, and gaps under about a point mean little. A player who
          is hurt is ranked at full health. Written with numbers through {through}. The photographs are ESPN headshots.
        </Note>
      </div>
    </section>
  );
}
