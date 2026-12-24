"use client";

import { focusMain } from "@/components/layout/focus-main";

/**
 * The first Tab stop of every page: past the masthead and past the strip under it, which holds up
 * to thirty links of its own. Without scripts the address alone leads to the page's container.
 */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="skip-link"
      onClick={(event) => {
        if (focusMain({ scroll: true })) event.preventDefault();
      }}
    >
      Skip to the page
    </a>
  );
}
