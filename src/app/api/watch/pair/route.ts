import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { logFailure } from "@/lib/log";
import { decryptPayload, hashPairingCode, normalizePairingCode } from "@/lib/watch/pairing";
import { anonClient, readJson, userClient, watchError } from "@/lib/watch/route.server";
import { watchPairSchema } from "@/lib/validation/watch";

const BAD_CODE = "That code didn't work. Check it, or make a new one under More → Apple Watch.";

/** The watch typing its pairing code: swaps the code (once) for the watch's own sign-in session. */
export async function POST(request: Request) {
  const read = await readJson(request);
  if (!read.ok) return read.response;
  const parsed = watchPairSchema.safeParse(read.body);
  if (!parsed.success) return watchError(400, parsed.error.issues[0]?.message ?? BAD_CODE);
  const code = normalizePairingCode(parsed.data.code);
  if (!code) return watchError(400, BAD_CODE);

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const ipHash = createHash("sha256").update(`fitplan-watch-ip|${ip}`).digest("hex");
  const anon = anonClient();
  const { data, error } = await anon.rpc("watch_claim_pairing", { p_code_hash: hashPairingCode(code), p_ip_hash: ipHash });
  if (error?.code === "53400") return watchError(429, "Too many tries. Wait 10 minutes and make a new code.");
  if (error) {
    logFailure("watch", "claim", error);
    return watchError(500, "Couldn't pair right now. Please try again.");
  }
  const claim = data as { deviceId: string; payload: string } | null;
  if (!claim) return watchError(400, BAD_CODE);

  const refreshToken = await decryptPayload(claim.payload, code);
  if (!refreshToken) return watchError(400, BAD_CODE);
  // Rotate straight away, so the token that passed through the server is never the one the watch keeps.
  const { data: fresh, error: refreshError } = await anon.auth.refreshSession({ refresh_token: refreshToken });
  const session = fresh?.session;
  if (refreshError || !session) {
    logFailure("watch", "pair refresh", refreshError);
    return watchError(400, "That code has expired. Make a new one under More → Apple Watch.");
  }
  if (parsed.data.deviceName) {
    await userClient(session.access_token).from("watch_devices").update({ name: parsed.data.deviceName }).eq("id", claim.deviceId);
  }
  return NextResponse.json({
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at ?? null,
    deviceId: claim.deviceId,
  });
}
