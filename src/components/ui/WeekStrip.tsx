import { ChevronGlyph } from "@/components/layout/Glyphs";
import { SiteLink } from "@/components/layout/SiteLink";
import { StripScroller } from "@/components/ui/StripScroller";
import type { WeekView } from "@/lib/view/week-strip";

const MARK = { won: "strip-mark", lost: "strip-mark strip-mark-lost", next: "strip-mark strip-mark-next", none: "strip-mark strip-mark-none" };

/**
 * WeekStrip: seven days under the masthead, a square for each game: solid when the favorite
 * won, hollow when it lost, gray while it is to come, a gray outline when there was no favorite
 * to judge. Every day is a link, so a day has an address and no state lives here. The arrows
 * lead to the week before and after; `jump` is the control for any other date (DateJump).
 * Day pages use <DateStrip /> (src/components/live/DateStrip.tsx), which loads the week.
 */
export function WeekStrip({ week, jump }: { week: WeekView; jump?: React.ReactNode }) {
  return (
    <nav aria-label="Days" className="strip strip-week">
      <div className="strip-in">
        <StripScroller className="strip-days" arrows={false}>
          {week.earlier ? (
            <li className="strip-turn strip-turn-start">
              <SiteLink href={week.earlier} aria-label="Earlier days">
                <ChevronGlyph to="left" />
              </SiteLink>
            </li>
          ) : null}
          {week.days.map((day, index) =>
            day === null ? (
              <li key={index} aria-hidden="true" className="strip-day-cell" />
            ) : (
              <li key={day.etDate} className="strip-day-cell">
                <SiteLink href={day.href} className="strip-day-link" aria-current={day.selected ? "date" : undefined} aria-label={day.say}>
                  {day.label}
                  <span className="strip-marks">
                    {day.marks.map((mark, at) => (
                      <i key={at} className={MARK[mark]} />
                    ))}
                    {day.marks.length === 0 ? (
                      <small>
                        <span className="v-wide">No games</span>
                        <span className="v-narrow">None</span>
                      </small>
                    ) : null}
                  </span>
                </SiteLink>
              </li>
            ),
          )}
          {week.later ? (
            <li className="strip-turn strip-turn-end">
              <SiteLink href={week.later} aria-label="Later days">
                <ChevronGlyph to="right" />
              </SiteLink>
            </li>
          ) : null}
          {jump || week.todayHref ? (
            <li className="strip-jump">
              {week.todayHref ? <SiteLink href={week.todayHref}>Today</SiteLink> : null}
              {jump}
            </li>
          ) : null}
        </StripScroller>
      </div>
    </nav>
  );
}
