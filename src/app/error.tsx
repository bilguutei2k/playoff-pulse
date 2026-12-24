"use client";

import { useRouter } from "next/navigation";
import { startTransition, useEffect } from "react";
import { WaysOn } from "@/components/layout/WaysOn";
import { PageStamp } from "@/components/live/FreshnessGuard";
import { PageTitle } from "@/components/ui/PageTitle";

/**
 * A page that failed to render. The masthead and footer stay; the reader gets a plain
 * explanation, a retry that asks the server for the page again, and ways on. Never shows the
 * error itself.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();

  useEffect(() => {
    // Kept for the browser console; the reader sees only the message below.
    console.error(error);
  }, [error]);

  const retry = () => {
    startTransition(() => {
      router.refresh();
      reset();
    });
  };

  return (
    <main className="pp-container">
      <PageStamp generatedAt={null} />
      <PageTitle
        title="This page could not be shown"
        note={
          <>
            Part of it failed to load. Trying again usually fixes it.{" "}
            <button type="button" onClick={retry} className="v-link misc-retry">
              Try again
            </button>
          </>
        }
      />
      <WaysOn />
    </main>
  );
}
