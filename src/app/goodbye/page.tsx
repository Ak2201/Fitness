import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Account deleted" };

export default function GoodbyePage() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-3 px-4 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Your account is deleted</h1>
      <p className="text-muted-foreground">Everything you stored in {APP_NAME} has been removed, including your photos. Thanks for using it.</p>
      <Link href="/" className="text-sm font-medium underline">
        Back to the start page
      </Link>
    </main>
  );
}
