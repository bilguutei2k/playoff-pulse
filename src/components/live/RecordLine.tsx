import { SiteLink } from "@/components/layout/SiteLink";
import { recordLine } from "@/lib/view/front-copy";

/** Under a list of games: that they are scored in public, how many have been, and the way to the record. No score here. */
export function RecordLine({ scored, className = "" }: { scored: number; className?: string }) {
  return (
    <p className={`text-13 leading-[1.5] text-ink-2 ${className}`}>
      {recordLine(scored)}{" "}
      <SiteLink href="/record" className="py-2 font-bold whitespace-nowrap text-ink hover:underline hover:underline-offset-4">
        Record <span aria-hidden>→</span>
      </SiteLink>
    </p>
  );
}
