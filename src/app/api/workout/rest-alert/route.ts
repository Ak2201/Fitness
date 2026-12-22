import { getApiUser } from "@/lib/auth/session";
import { handleRestAlert } from "./route.server";

/** The live workout's rest-over alert: PUT { seconds } to set it, DELETE to clear it. See route.server.ts. */
export async function PUT(request: Request) {
  return handleRestAlert(request, await getApiUser());
}

export async function DELETE(request: Request) {
  return handleRestAlert(request, await getApiUser());
}
