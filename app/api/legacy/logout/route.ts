import { logout } from "@/lib/solar-api";
import { clearSession, getSession } from "@/lib/session";

export async function POST(): Promise<Response> {
  const session = await getSession();
  if (session) {
    await logout(session.accessToken, session.userId);
  }
  await clearSession();
  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
