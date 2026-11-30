import type { Metadata } from "next";
import { ChartLine, Flame, Scale } from "lucide-react";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Progress</h1>
      <ComingSoon icon={Scale} title="Body weight trend" phase={4} description="Daily weigh-ins with a 7-day average and trend line." />
      <ComingSoon icon={ChartLine} title="Strength" phase={4} description="Estimated 1RM per exercise over time." />
      <ComingSoon
        icon={Flame}
        title="Calorie balance"
        phase={5}
        description="Intake − (BMR + activity + exercise) per day and week. Adaptive suggestions arrive in Phase 6."
      />
    </div>
  );
}
