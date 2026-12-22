import Link from "next/link";
import { Dumbbell } from "lucide-react";
import { IconTile } from "@/components/ui/icon-tile";
import { APP_NAME } from "@/lib/config";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-10">
      <Link href="/" className="mb-8 flex min-h-11 items-center gap-3 rounded-xl text-lg font-semibold">
        <IconTile size="lg" solid>
          <Dumbbell />
        </IconTile>
        {APP_NAME}
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
