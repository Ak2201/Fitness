import "server-only";
import { cookies } from "next/headers";
import { dateInZone, TZ_COOKIE } from "./zone";

/**
 * The signed-in user's local date, from the time-zone cookie (UTC until the browser has set it).
 * The clock is read only after cookies() so it's always request-time, never during prerendering.
 */
export async function getUserToday(): Promise<string> {
  const tz = (await cookies()).get(TZ_COOKIE)?.value;
  return dateInZone(new Date(), tz ? decodeURIComponent(tz) : undefined);
}
