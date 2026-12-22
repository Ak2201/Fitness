import type { Metadata } from "next";
import { FileUp } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ListGroup, ListRow } from "@/components/ui/list";
import { pageGrid } from "../styles";
import { DataControls } from "./DataControls";

export const metadata: Metadata = { title: "Your data" };

export default function DataPage() {
  return (
    <div className={pageGrid}>
      <PageHeader title="Your data" description="Everything you log is yours: take a copy any time, or delete it all." back={{ href: "/more", label: "More" }} />
      {/* Import from another app (Phase 15) */}
      <ListGroup aria-label="Import">
        <ListRow href="/more/data/import" icon={<FileUp />} title="Import workouts" subtitle="From another app's CSV export" />
      </ListGroup>
      <DataControls />
    </div>
  );
}
