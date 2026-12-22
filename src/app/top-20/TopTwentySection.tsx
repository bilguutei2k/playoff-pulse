import { SiteLink } from "@/components/layout/SiteLink";
import { TeamLogo } from "@/components/live/TeamLogo";
import type { PageData } from "@/lib/rankings/page-data";
import { teamColor } from "@/lib/view/teams";
import pageJson from "../../../data/rankings/2026-12/page.json";
import { Headshot } from "./PlayerCard";

const data = pageJson as unknown as PageData;

/**
 * The 548 Top 20 as a section of /rankings: the 20 in order, each row a link to his card on
 * /top-20, which has the arithmetic and the method. The same frozen page.json as that page.
 * It lives beside the page so tests/top20-claims.test.ts and top20-page.test.ts read it too.
 */
export function TopTwentySection({ id, className = "" }: { id: string; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`t20 ${className}`}>
      <div className="sh !mb-0">
        <h2 id={`${id}-title`}>The 548 Top 20</h2>
        <SiteLink href="/top-20">Full write-up</SiteLink>
      </div>
      <p className="mt-2 text-14 text-ink-2">{`${data.editionLabel} edition · ${`figures through ${data.throughLabel}`.replaceAll(" ", "\u00a0")}`}</p>
      <p className="mt-4 max-w-3xl text-17 font-bold leading-[1.4] text-ink text-pretty sm:text-21">{data.question}</p>
      <p className="mt-2 max-w-3xl text-14 leading-[1.5] text-ink-2 text-pretty">
        This is an editorial ranking, not a forecast. The 548 score is one input among several. A score of 50 is an average rotation
        player, and gaps under about a point mean little. A player who is hurt is ranked at full health.
      </p>
      <ol className="t20-list mt-6">
        {data.cards.map((card) => (
          <li key={card.athleteId}>
            <SiteLink href={`/top-20#rank-${card.rank}`} className="t20-list-row group">
              <span className="figure num text-21 sm:text-26">{card.rank}</span>
              <span className="t20-list-photo" style={{ borderColor: teamColor(card.teamId) }}>
                <Headshot src={card.headshot} name="" initials={card.initials} width={84} />
              </span>
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-x-2.5">
                  <span className="text-15 font-bold leading-tight text-ink group-hover:underline group-hover:underline-offset-4 sm:text-17">{card.name}</span>
                  <span className="inline-flex items-center gap-1 text-13 text-ink-2">
                    <TeamLogo teamId={card.teamId} size={16} />
                    {card.team}
                  </span>
                </span>
                {card.commentary ? (
                  <span className="mt-0.5 block text-13 leading-[1.35] text-ink-2 text-pretty sm:text-14">{card.commentary.kicker}</span>
                ) : null}
              </span>
              <span className="tabular text-right text-17 font-bold text-ink">
                <span className="sr-only">, score </span>
                {card.score.toFixed(1)}
              </span>
            </SiteLink>
          </li>
        ))}
      </ol>
      <p className="mt-4 max-w-3xl text-13 text-ink-2 text-pretty">
        Each name opens his card, with the arithmetic behind his score. The{" "}
        <SiteLink href="/top-20" className="pp-link">
          full write-up
        </SiteLink>{" "}
        also has who just missed, what other weights would change, and the method. The photographs are ESPN headshots.
      </p>
    </section>
  );
}
