import { handleRestAlerts } from "./route.server";

/** pg_cron → POST { alerts: [{ endpoint, p256dh, auth }] } with Bearer CRON_SECRET; see route.server.ts. */
export async function POST(request: Request) {
  return handleRestAlerts(request);
}
