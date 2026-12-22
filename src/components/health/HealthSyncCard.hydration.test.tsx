// @vitest-environment jsdom
import { act } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/(app)/activity/actions", () => ({ deleteActivity: vi.fn() }));

import { ActivityList, type ActivityRow } from "@/components/activity/ActivityList";
import { HealthSyncCard } from "./HealthSyncCard";

const realNumber = Number.prototype.toLocaleString;
const realDate = Date.prototype.toLocaleDateString;

/** Makes the "browser" use another default locale and time zone than the "server" did. */
function pretendOtherDevice() {
  vi.spyOn(Number.prototype, "toLocaleString").mockImplementation(function (this: number, locales?: Intl.LocalesArgument, opts?: Intl.NumberFormatOptions) {
    return realNumber.call(this, locales ?? "de-DE", opts);
  });
  vi.spyOn(Date.prototype, "toLocaleDateString").mockImplementation(function (this: Date, locales?: Intl.LocalesArgument, opts?: Intl.DateTimeFormatOptions) {
    // A browser whose date data spells things differently ("Mon 21 Sep" instead of Node's "Mon, 21 Sept").
    const s = realDate.call(this, locales ?? "de-DE", { ...opts, timeZone: opts?.timeZone ?? "Pacific/Kiritimati" });
    return s.replace(",", "").replace("Sept", "Sep") + " ";
  });
}

async function hydrationErrors(ui: React.ReactElement): Promise<unknown[]> {
  const container = document.createElement("div");
  container.innerHTML = renderToString(ui);
  document.body.appendChild(container);
  pretendOtherDevice();
  const errors: unknown[] = [];
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  let root: ReturnType<typeof hydrateRoot> | undefined;
  await act(async () => {
    root = hydrateRoot(container, ui, { onRecoverableError: (e) => errors.push(e) });
  });
  await act(async () => root?.unmount());
  consoleError.mockRestore();
  container.remove();
  return errors;
}

afterEach(() => vi.restoreAllMocks());

describe("Activity page hydration", () => {
  it("HealthSyncCard renders the same numbers on the server and in a browser with another locale", async () => {
    const status = { lastSyncedAt: "2026-12-21T08:00:00Z", today: { activeKcal: 1234.4, steps: 123456 }, workoutsToday: 2 };
    expect(await hydrationErrors(<HealthSyncCard status={status} />)).toEqual([]);
  });

  it("ActivityList renders the same day labels on the server and in a browser with another locale and time zone", async () => {
    const rows: ActivityRow[] = [
      { id: "a", performed_on: "2026-09-21", type: "walking", name: null, duration_min: 32.4, intensity: "moderate", calories: 1180.6, calories_estimated: true, source: "manual" },
      { id: "b", performed_on: "2026-12-20", type: "running", name: "Evening run", duration_min: 41, intensity: null, calories: 402, calories_estimated: false, source: "apple_health" },
    ];
    expect(await hydrationErrors(<ActivityList rows={rows} />)).toEqual([]);
  });
});
