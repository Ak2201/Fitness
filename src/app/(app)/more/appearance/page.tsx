import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { pageGrid } from "../styles";
import { ThemePicker } from "./ThemePicker";

export const metadata: Metadata = { title: "Appearance" };

export default function AppearancePage() {
  return (
    <div className={pageGrid}>
      <PageHeader title="Appearance" description="Choose light or dark, or let the app follow your phone." back={{ href: "/more", label: "More" }} />
      <ThemePicker />
    </div>
  );
}
