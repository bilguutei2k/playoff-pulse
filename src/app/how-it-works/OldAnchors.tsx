"use client";

import { useEffect } from "react";
import { METHOD_ANCHORS, METHOD_HREF } from "./method/sections";

/**
 * The full method lived at this address until December 2026, and a link into it, such as
 * /how-it-works#roster-state, reaches the server without its fragment. This sends the known
 * ones on to the method page.
 */
export function OldAnchors() {
  useEffect(() => {
    const anchor = window.location.hash.slice(1).replace(/-title$/, "");
    if (METHOD_ANCHORS.includes(anchor)) window.location.replace(`${METHOD_HREF}#${anchor}`);
  }, []);
  return null;
}
