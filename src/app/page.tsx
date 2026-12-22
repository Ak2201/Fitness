import Link from "next/link";
import { ChartLine, ClipboardList, Dumbbell, NotebookPen, ShieldCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { APP_NAME, DISCLAIMER } from "@/lib/config";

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
          <IconTile solid>
            <Dumbbell />
          </IconTile>
          {APP_NAME}
        </span>
        <Link
          href="/login"
          className="-mr-2 inline-flex h-11 items-center rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors duration-(--dur-fast) hover:text-foreground"
        >
          Log in
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4">
        <section className="py-14 sm:py-24">
          <h1 className="max-w-2xl font-display text-4xl leading-[1.1] font-bold tracking-[-0.015em] text-balance [font-stretch:92%] sm:text-5xl sm:leading-[1.05]">
            Plan, log and track: food, training and health in one place.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground text-pretty">
            Answer a few questions and get a plan built on proven formulas, with every number explained. Then log
            your days and watch the trend.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup" className={buttonVariants({ size: "xl" })}>
              Get started, it&apos;s free
            </Link>
            <Link href="/login" className={buttonVariants({ variant: "outline", size: "xl" })}>
              I have an account
            </Link>
          </div>
        </section>

        <section className="grid gap-4 pb-14 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-border/70 bg-card p-5 shadow-card">
              <IconTile size="lg" tone="brand">
                <f.icon />
              </IconTile>
              <h2 className="mt-3 text-base font-semibold">{f.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </section>

        <p className="flex items-start gap-2 pb-8 text-[13px] leading-[18px] text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0" aria-hidden />
          Your data is private to your account. {DISCLAIMER}
        </p>
      </main>
    </div>
  );
}
