"use server";

import { redirect } from "next/navigation";
import { logout } from "@/lib/solar-api";
import { clearSession, getSession } from "@/lib/session";

export async function logoutAction(): Promise<void> {
  const session = await getSession();
  if (session) {
    await logout(session.accessToken, session.userId);
  }
  await clearSession();
  redirect("/login");
}
