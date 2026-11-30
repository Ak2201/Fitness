import "server-only";
import { cookies } from "next/headers";
import { dateInZone, TZ_COOKIE } from "./zone";

/** The signed-in user's local date, from the time-zone cookie (UTC until the browser has set it). */
export async function getUserToday(now: Date = new Date()): Promise<string> {
  const tz = (await cookies()).get(TZ_COOKIE)?.value;
  return dateInZone(now, tz ? decodeURIComponent(tz) : undefined);
}
