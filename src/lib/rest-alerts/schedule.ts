/** The database only keeps rest alerts due within 15 minutes of being set (rest_alerts check). */
export const REST_ALERT_MAX_SECONDS = 900;

/** Whole seconds until a rest ending at `endsAt` (epoch ms), or null when it's over, nearly over or too long to alert. */
export function restAlertSeconds(endsAt: number, now: number): number | null {
  if (!Number.isFinite(endsAt) || !Number.isFinite(now)) return null;
  const left = endsAt - now;
  if (left < 1000) return null;
  const seconds = Math.ceil(left / 1000);
  return seconds <= REST_ALERT_MAX_SECONDS ? seconds : null;
}

export interface RestAlertRow {
  user_id: string;
  created_at: string;
  due_at: string;
  /** The push endpoint of the device that set it (already checked to be the user's), or null for every device. */
  endpoint: string | null;
}

/**
 * The rest_alerts row for an upsert. Both times come from one server clock reading: the database checks
 * due_at > created_at and due_at ≤ created_at + 15 minutes, so created_at must be refreshed on every upsert.
 * The endpoint is always written (null included), so an alert moved by another device goes to that device.
 */
export function restAlertRow(userId: string, seconds: number, now: Date, endpoint: string | null = null): RestAlertRow {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > REST_ALERT_MAX_SECONDS) throw new RangeError("rest alert length out of range");
  return { user_id: userId, created_at: now.toISOString(), due_at: new Date(now.getTime() + seconds * 1000).toISOString(), endpoint };
}
