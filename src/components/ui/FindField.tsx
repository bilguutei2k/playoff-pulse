"use client";

import { useRef } from "react";
import { CloseGlyph, SearchGlyph } from "@/components/layout/Glyphs";

/**
 * FindField: the field that filters a list on the page as the reader types ("Player or team").
 * The list it filters says how many it found.
 *
 *   <FindField label="Player or team" value={query} onChange={setQuery} />
 *
 * Its width is its parent's (488px in the drawings). Escape or the cross clears it.
 */
export function FindField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="v-find">
      <SearchGlyph size={18} />
      <input
        ref={input}
        type="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={60}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onChange("");
          }
        }}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear"
          onClick={() => {
            onChange("");
            input.current?.focus();
          }}
        >
          <CloseGlyph />
        </button>
      ) : null}
    </div>
  );
}
