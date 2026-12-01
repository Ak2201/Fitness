import { checkServerEnv, isDeployed } from "@/lib/env";

/** Runs once when a server instance starts: on the host, refuse to serve with a broken environment. */
export function register() {
  const deployed = isDeployed(process.env);
  const { errors, warnings } = checkServerEnv(process.env, deployed);
  for (const w of warnings) console.warn(`[env] ${w}`);
  if (errors.length === 0) return;
  const message = `[env] ${errors.join(" ")}`;
  if (deployed) throw new Error(message);
  console.error(message);
}
