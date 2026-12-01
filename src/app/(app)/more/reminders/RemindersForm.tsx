"use client";

import { Bell, BellOff, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { base64UrlToBytes } from "@/lib/reminders/vapid";
import { installHint } from "@/lib/pwa/install";
import { removePushSubscription, savePushSubscription, saveReminderSettings, sendTestReminder } from "./actions";

type Times = { breakfast: string; lunch: string; dinner: string; weighIn: string; gym: string };
const ROWS: { key: keyof Times; label: string; detail: string; fallback: string }[] = [
  { key: "breakfast", label: "Breakfast", detail: "if nothing's logged for breakfast", fallback: "09:00" },
  { key: "lunch", label: "Lunch", detail: "if nothing's logged for lunch", fallback: "13:30" },
  { key: "dinner", label: "Dinner", detail: "if nothing's logged for dinner", fallback: "20:30" },
  { key: "weighIn", label: "Weigh-in", detail: "if you haven't weighed in today", fallback: "07:30" },
  { key: "gym", label: "Gym days", detail: "on your gym days, if you haven't trained yet", fallback: "17:30" },
];
type PhoneState = "checking" | "on" | "off" | "denied" | "install" | "unsupported";

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker?.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

export function RemindersForm({ initial, vapidPublicKey, phones }: { initial: Times; vapidPublicKey: string | null; phones: number }) {
  const router = useRouter();
  const [times, setTimes] = useState<Times>(initial);
  const [phone, setPhone] = useState<PhoneState>("checking");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  useEffect(() => {
    const check = async () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const hint = installHint({ userAgent: navigator.userAgent, standalone, touchPoints: navigator.maxTouchPoints ?? 0, canPrompt: false });
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setPhone(hint === "ios-safari" || hint === "ios-other" ? "install" : "unsupported");
      }
      if (Notification.permission === "denied") return setPhone("denied");
      setPhone((await currentSubscription()) ? "on" : "off");
    };
    void check();
  }, []);

  const say = (ok: boolean, text: string) => setMessage({ ok, text });

  const turnOn = () =>
    start(async () => {
      setMessage(null);
      if (!vapidPublicKey) return say(false, "Reminders aren't set up on the server yet.");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setPhone(permission === "denied" ? "denied" : "off");
        return say(false, "Notifications weren't allowed.");
      }
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) return say(false, "Open the installed app (or reload once) and try again.");
      try {
        const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(vapidPublicKey) }));
        const r = await savePushSubscription(sub.toJSON());
        if (!r.ok) return say(false, r.error);
        setPhone("on");
        say(true, "Notifications are on for this phone.");
        router.refresh();
      } catch {
        say(false, "This browser couldn't turn on notifications.");
      }
    });

  const turnOff = () =>
    start(async () => {
      setMessage(null);
      const sub = await currentSubscription();
      if (sub) {
        await removePushSubscription({ endpoint: sub.endpoint });
        await sub.unsubscribe().catch(() => false);
      }
      setPhone("off");
      say(true, "Notifications are off for this phone.");
      router.refresh();
    });

  const test = () =>
    start(async () => {
      setMessage(null);
      const r = await sendTestReminder();
      say(r.ok, r.ok ? "Sent. It should appear in a few seconds." : r.error);
    });

  const save = () =>
    start(async () => {
      setMessage(null);
      setFieldErrors({});
      const r = await saveReminderSettings({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, ...times });
      if (r.ok) say(true, "Reminder times saved.");
      else {
        setFieldErrors(r.fieldErrors ?? {});
        say(false, r.error);
      }
    });

  return (
    <div className="grid gap-5">
      <section className="grid gap-3 rounded-xl border bg-card p-4" aria-labelledby="phone-h">
        <h2 id="phone-h" className="font-semibold">
          This phone
        </h2>
        {phone === "install" && (
          <p className="text-sm text-muted-foreground">
            On iPhone, reminders work in the installed app: tap Share, then Add to Home Screen, and open it from your home screen.
          </p>
        )}
        {phone === "unsupported" && <p className="text-sm text-muted-foreground">This browser can&apos;t show notifications.</p>}
        {phone === "denied" && (
          <p className="text-sm text-muted-foreground">Notifications are blocked for this site. Allow them in your phone&apos;s settings, then come back.</p>
        )}
        {(phone === "off" || phone === "checking") && (
          <Button className="h-11" onClick={turnOn} disabled={pending || phone === "checking"}>
            <Bell aria-hidden /> Turn on notifications
          </Button>
        )}
        {phone === "on" && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="h-11 flex-1" onClick={test} disabled={pending}>
              <Send aria-hidden /> Send a test
            </Button>
            <Button variant="ghost" className="h-11" onClick={turnOff} disabled={pending}>
              <BellOff aria-hidden /> Turn off
            </Button>
          </div>
        )}
        {phones > (phone === "on" ? 1 : 0) && (
          <p className="text-xs text-muted-foreground">
            Also on {phones - (phone === "on" ? 1 : 0)} other {phones - (phone === "on" ? 1 : 0) === 1 ? "device" : "devices"}.
          </p>
        )}
        <p className="text-xs text-muted-foreground">Notifications only say what to log, never your weight, food or other health details.</p>
      </section>

      <section className="grid gap-1 rounded-xl border bg-card p-2" aria-labelledby="times-h">
        <h2 id="times-h" className="px-2 pt-2 pb-1 font-semibold">
          When
        </h2>
        {ROWS.map((r) => {
          const on = times[r.key] !== "";
          return (
            <div key={r.key} className="flex items-center gap-3 rounded-lg px-2 py-2">
              <input
                type="checkbox"
                id={`on-${r.key}`}
                checked={on}
                onChange={(e) => setTimes((t) => ({ ...t, [r.key]: e.target.checked ? r.fallback : "" }))}
                className="size-5 accent-primary"
              />
              <label htmlFor={`on-${r.key}`} className="min-w-0 flex-1">
                <span className="block font-medium">{r.label}</span>
                <span className="block text-xs text-muted-foreground">{r.detail}</span>
              </label>
              <input
                type="time"
                aria-label={`${r.label} reminder time`}
                value={times[r.key]}
                min="04:00"
                max="23:00"
                disabled={!on}
                onChange={(e) => setTimes((t) => ({ ...t, [r.key]: e.target.value }))}
                aria-invalid={Boolean(fieldErrors[r.key])}
                className="h-10 rounded-lg border border-input bg-background px-2 text-base tabular-nums disabled:opacity-40 aria-invalid:border-destructive"
              />
            </div>
          );
        })}
        <Button className="m-2 h-11" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save times"}
        </Button>
      </section>

      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-emerald-700 dark:text-emerald-400" : "text-sm text-destructive"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
