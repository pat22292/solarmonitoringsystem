"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { DASHBOARD_DATA_TAG } from "@/lib/dashboard-data";
import { logout } from "@/lib/solar-api";
import {
  clearSession,
  getSession,
  refreshSessionIfNeeded,
} from "@/lib/session";

export async function logoutAction(): Promise<void> {
  const session = await getSession();
  if (session) {
    await logout(session.accessToken, session.userId);
  }
  await clearSession();
  redirect("/login");
}

/**
 * Renew the access token before the client asks for a fresh dashboard.
 *
 * A Server Action can write the session cookie, so refreshing here means the
 * next `router.refresh()` renders the dashboard normally instead of falling
 * back to the session-refresh screen and a full document navigation.
 */
async function refreshSessionForDashboard(): Promise<void> {
  const session = await getSession();
  if (!session) return;
  await refreshSessionIfNeeded(session);
}

/** Refresh the token without forcing the cached telemetry to expire. */
export async function syncDashboardSession(): Promise<void> {
  await refreshSessionForDashboard();
}

export async function refreshDashboardData(): Promise<void> {
  await refreshSessionForDashboard();

  // Expire the cached telemetry so the following router.refresh() fetches
  // fresh upstream data instead of serving the 30s stale snapshot.
  updateTag(DASHBOARD_DATA_TAG);
}
