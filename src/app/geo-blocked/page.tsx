import type { Metadata } from "next";
import { GeoBlockNotice } from "@/components/GeoBlockNotice";

export const metadata: Metadata = { title: "Not available in your region" };

export default function GeoBlockedPage() {
  return (
    <div className="px-4 py-20">
      <GeoBlockNotice />
    </div>
  );
}
