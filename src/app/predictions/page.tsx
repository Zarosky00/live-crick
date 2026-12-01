import type { Metadata } from "next";
import { PageTransition } from "@/components/PageTransition";
import { PredictionsView } from "@/components/PredictionsView";

export const metadata: Metadata = { title: "My Predictions" };

export default function PredictionsPage() {
  return (
    <PageTransition>
      <PredictionsView />
    </PageTransition>
  );
}
