"use client";

import { focusMain } from "@/components/layout/focus-main";

/**
 * The footer's "Back to top". It scrolls (at once under prefers-reduced-motion) and moves
 * focus to the page's <main>, so the next Tab starts from the top of the content rather than
 * from the footer.
 */
export function BackToTop() {
  const toTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "instant" : "smooth" });
    focusMain({ scroll: false });
  };
  return (
    <button type="button" className="v-link foot-top" onClick={toTop}>
      Back to top
    </button>
  );
}
