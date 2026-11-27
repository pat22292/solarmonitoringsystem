import { legacyDashboardPage, legacyLoginPage } from "@/lib/legacy-page";
import { getSession, needsTokenRefresh } from "@/lib/session";

function html(body: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(request: Request): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return html(legacyLoginPage());
  }
  if (needsTokenRefresh(session)) {
    return Response.redirect(
      new URL("/api/session/refresh?next=%2Flegacy", request.url),
      307,
    );
  }
  return html(legacyDashboardPage(session.account));
}
