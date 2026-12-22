import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { pageGrid } from "../styles";
import { DataControls } from "./DataControls";

export const metadata: Metadata = { title: "Your data" };

export default function DataPage() {
  return (
    <div className={pageGrid}>
      <PageHeader title="Your data" description="Everything you log is yours: take a copy any time, or delete it all." back={{ href: "/more", label: "More" }} />
      <DataControls />
    </div>
  );
}
