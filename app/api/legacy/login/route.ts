import { SolarApiError, login } from "@/lib/solar-api";
import { setSession } from "@/lib/session";

export async function POST(request: Request): Promise<Response> {
  const raw = await request.text();
  const contentType = request.headers.get("content-type") ?? "";
  let account = "";
  let password = "";

  if (contentType.indexOf("application/json") !== -1) {
    try {
      const parsed = JSON.parse(raw) as { account?: string; password?: string };
      account = String(parsed.account ?? "");
      password = String(parsed.password ?? "");
    } catch {
      return Response.json(
        { ok: false, error: "Invalid request." },
        { status: 400 },
      );
    }
  } else {
    const params = new URLSearchParams(raw);
    account = params.get("account") ?? "";
    password = params.get("password") ?? "";
  }

  account = account.trim();
  password = password.trim();
  if (!account || !password) {
    return Response.json(
      { ok: false, error: "Enter both your account and password." },
      { status: 400 },
    );
  }
  if (account.length > 200 || password.length > 200) {
    return Response.json(
      { ok: false, error: "The account or password is too long." },
      { status: 400 },
    );
  }

  try {
    const result = await login(account, password);
    await setSession({
      accessToken: result.accessToken,
      tokenExpiresAt: result.accessTokenWillExpiredAt,
      refreshToken: result.refreshToken,
      refreshTokenExpiresAt: result.refreshTokenWillExpiredAt,
      userId: result.userId,
      account: result.account || account,
    });
    return Response.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof SolarApiError
        ? /password|account/i.test(error.message) && error.code === 7
          ? "Incorrect account or password."
          : error.message
        : "Unable to sign in right now. Please try again.";
    return Response.json({ ok: false, error: message }, { status: 401 });
  }
}
