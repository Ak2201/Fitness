import { AppShell } from "@/components/app-shell/AppShell";

// The shell is static so it renders instantly. Auth is enforced by src/proxy.ts and by
// requireUser() inside each page's streamed (Suspense) content.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
