import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Account deleted" };

export default function GoodbyePage() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-content-center justify-items-center gap-4 px-4 text-center">
      <IconTile size="lg">
        <CircleCheck />
      </IconTile>
      <h1 className="type-title">Your account is deleted</h1>
      <p className="text-sm text-muted-foreground">Everything you stored in {APP_NAME} has been removed, including your photos. Thanks for using it.</p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        Back to the start page
      </Link>
    </main>
  );
}
