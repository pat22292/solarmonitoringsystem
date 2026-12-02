import { io } from "next/cache";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AlertIcon, RefreshIcon, SunIcon } from "@/components/icons";
import { getDashboardData } from "@/lib/dashboard-data";
import { isAuthError, SolarApiError } from "@/lib/solar-api";
import { getSession, needsTokenRefresh } from "@/lib/session";
import { DashboardView } from "./dashboard-view";
import { SessionRefresh } from "./session-refresh";

export default function DashboardPage({
  searchParams,
}: PageProps<"/dashboard">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardContent({
  searchParams,
}: Pick<PageProps<"/dashboard">, "searchParams">) {
  const { voice } = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");

  // The token-expiry check uses Date.now(); keep it out of the prerender.
  await io();
  if (needsTokenRefresh(session)) {
    const next =
      voice === "prompt" ? "/dashboard?voice=prompt" : "/dashboard";

    // Do not redirect during render. With PPR the response has already
    // started streaming, so a render-time redirect is handled by the client
    // router, which blanks the app while the token exchange runs. Showing a
    // recovery UI and letting the browser navigate keeps something visible.
    return <SessionRefresh next={next} />;
  }

  let data: Awaited<ReturnType<typeof getDashboardData>>;
  try {
    data = await getDashboardData(session.accessToken);
  } catch (error) {
    if (isAuthError(error)) redirect("/login");

    const message =
      error instanceof SolarApiError
        ? error.message
        : "Could not load your solar data.";
    return <DashboardError message={message} />;
  }

  return (
    <DashboardView
      data={data}
      account={session.account}
      promptVoice={voice === "prompt"}
    />
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid-backdrop min-h-screen">
      <div className="mx-auto max-w-7xl space-y-5 px-5 py-8 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 animate-pulse items-center justify-center rounded-xl bg-solar-gold/20 text-solar-gold">
            <SunIcon className="h-5 w-5" />
          </div>
          <div className="h-4 w-32 animate-pulse rounded bg-white/10" />
        </div>
        <div className="grid gap-5 lg:grid-cols-[1.12fr_0.88fr]">
          <div className="h-72 animate-pulse rounded-3xl bg-white/[0.04]" />
          <div className="h-72 animate-pulse rounded-3xl bg-white/[0.04]" />
        </div>
        <div className="h-56 animate-pulse rounded-3xl bg-white/[0.04]" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="h-40 animate-pulse rounded-3xl bg-white/[0.04]" />
          ))}
        </div>
      </div>
    </div>
  );
}

function DashboardError({ message }: { message: string }) {
  return (
    <main className="grid-backdrop flex min-h-screen items-center justify-center px-5">
      <div className="panel w-full max-w-lg p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-400/10 text-red-300">
          <AlertIcon className="h-6 w-6" />
        </div>
        <h1 className="mt-5 text-xl font-bold text-white">
          Dashboard unavailable
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-solar-muted">{message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/dashboard" className="primary-button h-10 px-5 text-sm">
            <RefreshIcon className="h-4 w-4" />
            Try again
          </Link>
          <Link
            href="/login"
            className="pill h-10 px-5 transition-colors hover:border-solar-gold/40 hover:text-solar-gold"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
