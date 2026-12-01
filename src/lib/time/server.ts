import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { dateInZone, isValidTimeZone, TZ_COOKIE } from "./zone";

/**
 * The signed-in user's local date, from the time-zone cookie (UTC until the browser has set it).
 * connection() marks this as request-time before the clock is read, so it's never read while Next
 * prerenders or runtime-prefetches a page (cookies alone aren't enough there).
 */
export async function getUserToday(): Promise<string> {
  await connection();
  const tz = (await cookies()).get(TZ_COOKIE)?.value;
  return dateInZone(new Date(), tz ? decodeURIComponent(tz) : undefined);
}

/** The signed-in user's IANA time zone from the browser's cookie (undefined until it's set, or if invalid). */
export async function getUserTimeZone(): Promise<string | undefined> {
  const raw = (await cookies()).get(TZ_COOKIE)?.value;
  const tz = raw ? decodeURIComponent(raw) : undefined;
  return tz && isValidTimeZone(tz) ? tz : undefined;
}
