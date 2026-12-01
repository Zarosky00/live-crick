import type { Metadata } from "next";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { PageTransition } from "@/components/PageTransition";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminPage() {
  return (
    <PageTransition>
      <AdminConsole />
    </PageTransition>
  );
}
