import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { APP_NAME } from "@/lib/config";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-muted/40 px-4 py-10">
      <Link href="/" className="mb-8 flex items-center gap-2 text-lg font-semibold">
        <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
          <Dumbbell className="size-5" aria-hidden />
        </span>
        {APP_NAME}
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
