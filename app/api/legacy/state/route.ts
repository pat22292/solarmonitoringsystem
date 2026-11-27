import { loadLegacyState } from "@/lib/legacy-state";

export async function GET(): Promise<Response> {
  const result = await loadLegacyState();
  return Response.json(result.body, {
    status: result.status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
