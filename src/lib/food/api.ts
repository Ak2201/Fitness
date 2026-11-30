import { NextResponse } from "next/server";
import { createRateLimiter } from "./rateLimit";

/** 30 food lookups per minute per user, shared by search and detail routes. */
export const foodLookupLimiter = createRateLimiter({ limit: 30, windowMs: 60_000 });

const NO_STORE = { "Cache-Control": "private, no-store" };

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });

export const unauthorized = () => json({ error: "Sign in to search foods." }, 401);

export const tooMany = (retryAfterSeconds: number) =>
  json({ error: "Too many searches. Try again in a moment." }, 429, { "Retry-After": String(retryAfterSeconds) });
