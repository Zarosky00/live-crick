import type { Metadata } from "next";
import { LeaderboardView } from "@/components/LeaderboardView";
import { PageTransition } from "@/components/PageTransition";

export const metadata: Metadata = { title: "Leaderboard" };

export default function LeaderboardPage() {
  return (
    <PageTransition>
      <LeaderboardView />
    </PageTransition>
  );
}
