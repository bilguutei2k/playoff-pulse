"use client";

import { useEffect, useState } from "react";

type Tip = { text: string; x: number; y: number; share: number };

/**
 * What a tile says, over it: the game, the result and its Brier score, from the tile's own
 * accessible name. One listener for the whole wall, so the tiles stay plain server-rendered
 * links. A mouse shows it by pointing and the keyboard by focus; Escape puts it away. A finger
 * gets none: its tap opens the game.
 */
export function RecordWallTip({ children }: { children: React.ReactNode }) {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    if (!tip) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTip(null);
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [tip]);

  const show = (area: HTMLElement, target: EventTarget) => {
    const tile = (target as Element).closest<HTMLElement>(".re-t");
    if (!tile) return setTip(null);
    const [box, at] = [area.getBoundingClientRect(), tile.getBoundingClientRect()];
    const x = at.left + at.width / 2 - box.left;
    setTip({ text: tile.getAttribute("aria-label") ?? "", x, y: at.top - box.top, share: box.width > 0 ? x / box.width : 0.5 });
  };

  return (
    <div
      className="re-tip-area"
      onPointerOver={(event) => {
        if (event.pointerType === "mouse") show(event.currentTarget, event.target);
      }}
      onPointerLeave={() => setTip(null)}
      onFocus={(event) => {
        if ((event.target as Element).matches(":focus-visible")) show(event.currentTarget, event.target);
      }}
      onBlur={() => setTip(null)}
    >
      {children}
      {tip ? (
        // Shifted by its own share of the wall, so it never passes either edge.
        <span aria-hidden className="re-tip" style={{ left: tip.x, top: tip.y, transform: `translate(-${tip.share * 100}%, calc(-100% - 7px))` }}>
          {tip.text}
        </span>
      ) : null}
    </div>
  );
}
