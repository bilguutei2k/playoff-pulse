/**
 * Moves focus to the page's <main>, so the next Tab starts with the page itself and not with the
 * strip above it. Returns false when there is no such element. `scroll` also brings it into view.
 */
export function focusMain({ scroll }: { scroll: boolean }): boolean {
  const target = document.querySelector<HTMLElement>("main") ?? document.getElementById("main");
  if (!target) return false;
  if (!target.hasAttribute("tabindex")) {
    // Focusable for this move only; dropped again when focus leaves it.
    target.setAttribute("tabindex", "-1");
    target.setAttribute("data-focus-target", "");
    target.addEventListener(
      "blur",
      () => {
        target.removeAttribute("tabindex");
        target.removeAttribute("data-focus-target");
      },
      { once: true },
    );
  }
  target.focus({ preventScroll: !scroll });
  return true;
}
