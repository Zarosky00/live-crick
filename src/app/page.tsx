import { LiveCenter } from "@/components/LiveCenter";
import { PageTransition } from "@/components/PageTransition";

export default function HomePage() {
  return (
    <PageTransition>
      <LiveCenter />
    </PageTransition>
  );
}
