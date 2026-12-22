import { handleApiRead } from "@/lib/api/handler.server";

/** Read API: see docs/api.md. */
export function GET(request: Request) {
  return handleApiRead(request, "body-weight");
}
