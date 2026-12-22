import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { HealthImport } from "@/components/activity/HealthImport";

export const metadata: Metadata = { title: "Import Apple Health" };

export default function ImportPage() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <PageHeader title="Import Apple Health" back={{ href: "/activity", label: "Activity" }} />
      <HealthImport />
    </div>
  );
}
