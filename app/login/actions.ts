"use server";

import { redirect } from "next/navigation";
import { SolarApiError, login } from "@/lib/solar-api";
import { setSession } from "@/lib/session";

export type LoginState = {
  error?: string;
  account?: string;
};

export async function loginAction(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const account = String(formData.get("account") ?? "").trim();
  const password = String(formData.get("password") ?? "").trim();

  if (!account || !password) {
    return { account, error: "Enter both your account and password." };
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
  } catch (error) {
    if (error instanceof SolarApiError) {
      return {
        account,
        error:
          /password|account/i.test(error.message) && error.code === 7
            ? "Incorrect account or password."
            : error.message,
      };
    }
    return { account, error: "Unable to sign in right now. Please try again." };
  }

  redirect("/dashboard?voice=prompt");
}
