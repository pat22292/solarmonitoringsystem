import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AlertIcon, RefreshIcon, SunIcon } from "@/components/icons";
import { getDashboardData } from "@/lib/dashboard";
import { isAuthError, SolarApiError } from "@/lib/solar-api";
import { getSession } from "@/lib/session";
import { DashboardView } from "./dashboard-view";

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  const session = await getSession();
  if (!session) redirect("/login");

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

  return <DashboardView data={data} account={session.account} />;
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
