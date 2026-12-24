import { FlowThumb } from "@/components/charts/FlowThumb";
import { SectionHead } from "@/components/ui/SectionHead";
import { TextLink } from "@/components/ui/TextLink";
import { Tile } from "@/components/ui/Tile";
import { formatTimePt } from "@/lib/utils/dates";
import type { GameFlow } from "@/lib/view/game-flow-types";
import { exampleTitle, sealStory, type SealedExample } from "@/lib/view/how-page";
import { SEALS_SENTENCE } from "@/lib/view/how-to-read";
import { gameHref } from "@/lib/view/routes";

/**
 * "Then it is sealed": one finished game on a line, from its morning seal to its score, with the
 * chance it had while it was played. From 1024px the line runs across, below it runs down. Which
 * game, and every word and number, come from src/lib/view/how-page.ts.
 */
export function SealedStory({ example, flow, today }: { example: SealedExample; flow: GameFlow | null; today: string }) {
  const href = gameHref(example.gameId);
  const steps = sealStory(example, flow ? flow.periods.length : null);
  return (
    <section aria-labelledby="sealed-title" className="v-sec">
      <SectionHead
        id="sealed-title"
        title="Then it is sealed"
        right={
          <>
            <span className="hw-line-long">
              <TextLink href={href}>{exampleTitle(example, today)}</TextLink>
            </span>
            <span className="hw-line-short">
              <TextLink href={href}>Open the game</TextLink>
            </span>
          </>
        }
      />
      <ol className="hw-line">
        {steps.map(({ key, head, tile, counts, when, note }) => (
          <li key={key} data-counts={counts ? "" : undefined}>
            <p className="hw-line-head">{tile ? <Tile kind="sealed" code={tile.code} percent={tile.percent} /> : head}</p>
            <div className="hw-line-rail" aria-hidden>
              <i />
              {key === "tip" && flow ? (
                <span className="hw-line-field">
                  <FlowThumb flow={flow} awayId={example.awayId} homeId={example.homeId} />
                </span>
              ) : null}
            </div>
            <p className="hw-line-when">{"at" in when ? formatTimePt(when.at) : when.word}</p>
            <p className="hw-line-note">{note}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Before any finished game has a seal: how sealing works, in the approved words. */
export function SealedInWords() {
  return (
    <section aria-labelledby="sealed-title" className="v-sec">
      <SectionHead id="sealed-title" title="Then it is sealed" />
      <p className="hw-words">{SEALS_SENTENCE} The first finished game with a seal will be shown here.</p>
    </section>
  );
}
