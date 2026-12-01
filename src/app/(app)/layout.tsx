import { Suspense } from "react";
import { AppShell } from "@/components/app-shell/AppShell";
import { HealthAutoSync } from "@/components/health/HealthAutoSync";
import { KeepOffline } from "@/components/pwa/KeepOffline";
import { TimeZoneCookie } from "@/components/TimeZoneCookie";
import { ActiveWorkoutBar } from "@/components/workout/ActiveWorkoutBar";

// The shell is static so it renders instantly. Auth is enforced by src/proxy.ts and by
// requireUser() inside each page's streamed (Suspense) content.
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell>
      <TimeZoneCookie />
      <Suspense>
        <KeepOffline />
        <HealthAutoSync />
      </Suspense>
      {children}
      <Suspense>
        <ActiveWorkoutBar />
      </Suspense>
    </AppShell>
  );
}
