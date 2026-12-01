import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchView, MatchViewSkeleton } from "@/components/MatchView";
import { PageTransition } from "@/components/PageTransition";

export const metadata: Metadata = { title: "Match" };

/**
 * The page itself is static. The match id is read on the client with
 * `useParams`, so client navigations render at once from the live feed;
 * a direct visit shows the skeleton until hydration.
 */
export default function MatchPage() {
  return (
    <PageTransition>
      <Suspense fallback={<MatchViewSkeleton />}>
        <MatchView />
      </Suspense>
    </PageTransition>
  );
}
