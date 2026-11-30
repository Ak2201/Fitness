import type { Metadata } from "next";
import { CoachChat } from "@/components/ai/CoachChat";
import { aiConfigured } from "@/lib/ai/config";

export const metadata: Metadata = { title: "Coach" };

export default function CoachPage() {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Coach</h1>
      <CoachChat enabled={aiConfigured()} />
    </div>
  );
}
