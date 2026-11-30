import type { Metadata } from "next";
import { Search, Sparkles, Utensils } from "lucide-react";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Food" };

export default function FoodPage() {
  return (
    <div className="grid gap-4">
      <h1 className="text-2xl font-semibold tracking-tight">Food</h1>
      <ComingSoon
        icon={Utensils}
        title="Food log"
        phase={3}
        description="A day view with Breakfast, Lunch, Dinner and Snacks."
        bullets={[
          "Search USDA and Open Food Facts, each result tagged with its source",
          "Recent foods and quick add (just calories and macros)",
          "Nutrition values saved at logging time, so history never changes",
        ]}
      />
      <ComingSoon icon={Search} title="Barcode & search" phase={3} description="Find packaged foods fast." />
      <ComingSoon
        icon={Sparkles}
        title="Type what you ate"
        phase={6}
        description='Write "2 eggs, 1 roti, dal"; AI turns it into items, you confirm, then it saves.'
      />
    </div>
  );
}
