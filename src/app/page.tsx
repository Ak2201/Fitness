import Link from "next/link";
import { ChartLine, ClipboardList, Dumbbell, NotebookPen, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { APP_NAME, DISCLAIMER } from "@/lib/config";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    icon: ClipboardList,
    title: "Know what to do",
    body: "A personal plan: calorie and macro targets, a weekly workout split, and cardio you actually enjoy.",
  },
  {
    icon: NotebookPen,
    title: "Log what you did",
    body: "Food, sets, reps and activity, plus Apple Health data, in one place.",
  },
  {
    icon: ChartLine,
    title: "See if it's working",
    body: "Weight trend, strength trend, calorie balance, with weekly adjustments.",
  },
] as const;

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4">
        <span className="flex items-center gap-2 font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Dumbbell className="size-4" aria-hidden />
          </span>
          {APP_NAME}
        </span>
        <Link href="/login" className="text-sm font-medium text-muted-foreground hover:text-foreground">
          Log in
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4">
        <section className="py-14 sm:py-24">
          <h1 className="max-w-2xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Plan, log and track: food, training and health in one place.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground text-pretty">
            Answer a few questions and get a plan built on proven formulas, with every number explained. Then log
            your days and watch the trend.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup" className={cn(buttonVariants(), "h-12 px-6 text-base")}>
              Get started, it&apos;s free
            </Link>
            <Link href="/login" className={cn(buttonVariants({ variant: "outline" }), "h-12 px-6 text-base")}>
              I have an account
            </Link>
          </div>
        </section>

        <section className="grid gap-4 pb-14 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border bg-card p-5">
              <f.icon className="size-6 text-primary" aria-hidden />
              <h2 className="mt-3 font-semibold">{f.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </section>

        <p className="flex items-center gap-2 pb-8 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0" aria-hidden />
          Your data is private to your account. {DISCLAIMER}
        </p>
      </main>
    </div>
  );
}
