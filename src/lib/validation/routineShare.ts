import { z } from "zod";

/** A share link token: "fr_" + 32 random bytes as base64url (43 characters). */
export const SHARE_TOKEN = /^fr_[A-Za-z0-9_-]{43}$/;

export const shareTokenSchema = z.object({ token: z.string().regex(SHARE_TOKEN, "That link isn't valid.") });
export const routineShareSchema = z.object({ routineId: z.uuid() });
export const saveProgramSchema = z.object({ programId: z.string().max(60).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/) });
