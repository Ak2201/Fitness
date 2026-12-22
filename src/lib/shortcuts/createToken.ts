import { z } from "zod";

/**
 * Input for making a personal key. `canRead` (off unless asked for) lets the key use the read API
 * (GET /api/v1/*). It can't be changed later (no update policy): make a new key instead.
 */
export const createTokenSchema = z.object({
  name: z.string().trim().min(1, "Give it a name").max(40, "Keep it under 40 characters"),
  timezone: z
    .string()
    .max(64)
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    })
    .nullable(),
  canRead: z.boolean().default(false),
});
export type CreateTokenInput = z.input<typeof createTokenSchema>;
