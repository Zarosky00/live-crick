import type { Metadata } from "next";
import { PredictionsView } from "@/components/PredictionsView";

export const metadata: Metadata = { title: "My Predictions" };

export default function PredictionsPage() {
  return <PredictionsView />;
}
