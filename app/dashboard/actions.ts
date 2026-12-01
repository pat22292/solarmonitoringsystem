"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { DASHBOARD_DATA_TAG } from "@/lib/dashboard-data";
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

export async function refreshDashboardData(): Promise<void> {
  const session = await getSession();
  if (!session) return;

  // Expire the cached telemetry so the following router.refresh() fetches
  // fresh upstream data instead of serving the 30s stale snapshot.
  updateTag(DASHBOARD_DATA_TAG);
}
