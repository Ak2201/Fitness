import { z } from "zod";

export const credentialsSchema = z.object({
  email: z.email("Enter a valid email").max(254),
  // bcrypt (used by Supabase Auth) only considers the first 72 bytes
  password: z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters"),
});

export type Credentials = z.infer<typeof credentialsSchema>;
