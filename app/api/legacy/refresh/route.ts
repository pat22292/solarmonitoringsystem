import { revalidateTag } from "next/cache";
import { DASHBOARD_DATA_TAG } from "@/lib/dashboard-data";
import { getSession } from "@/lib/session";

export async function POST(): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return Response.json(
      { ok: false, error: "Not signed in." },
      { status: 401 },
    );
  }

  // Route Handlers cannot use updateTag(); expire immediately instead so the
  // next /api/legacy/state request blocks until fresh telemetry is available.
  revalidateTag(DASHBOARD_DATA_TAG, { expire: 0 });

  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
