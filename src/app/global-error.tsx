"use client";

import { useEffect } from "react";
import "./globals.css";
import { schibsted } from "@/app/fonts";
import { Mark548 } from "@/components/brand/Mark548";

/**
 * The last resort: the root layout itself failed, so this replaces it and must draw its own
 * <html>, masthead and styles. Plain links, so "Try again" and "home" load the page afresh
 * rather than through a router that may be what broke.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en" className={schibsted.variable}>
      <head>
        <title>Something went wrong · 548</title>
        <meta name="robots" content="noindex" />
      </head>
      <body className="antialiased">
        <header className="mast">
          <div className="pp-container mast-in">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load on purpose */}
            <a href="/" aria-label="548, home" className="mast-mark">
              <Mark548 height={36} />
            </a>
          </div>
        </header>
        <main className="pp-container">
          <div className="v-title">
            <h1>548 could not load this page</h1>
            <p className="v-title-note">
              Something failed before the page could be drawn. Loading it again usually fixes it.{" "}
              <button type="button" onClick={() => window.location.reload()} className="v-link misc-retry">
                Try again
              </button>
            </p>
          </div>
          <p className="misc-home">
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load on purpose */}
            <a href="/games" className="v-link">
              Today&apos;s games
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
