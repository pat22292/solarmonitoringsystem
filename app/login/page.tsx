import type { Metadata } from "next";
import {
  BoltIcon,
  ChartIcon,
  LeafIcon,
  LockIcon,
} from "@/components/icons";
import { HelioLogo } from "@/components/helio-logo";
import { LoginForm } from "./login-form";

const TITLE = "Helio · Watch your sun";
const DESCRIPTION =
  "Sign in to Helio for live solar generation, battery health, household load and grid flow from your Siseli solar plant — with custom voice alerts.";
const OG_IMAGE = "/helio-og.png";
const OG_IMAGE_ALT = "Helio solar monitoring system — your roof, in real time";

export const metadata: Metadata = {
  title: "Sign in",
  description: DESCRIPTION,
  alternates: { canonical: "/login" },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Helio · Solar Monitoring System",
    url: "/login",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: OG_IMAGE_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: OG_IMAGE, alt: OG_IMAGE_ALT }],
  },
};

export default function LoginPage() {
  return (
    <main className="grid-backdrop flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
      <div className="grid w-full max-w-6xl gap-6 lg:grid-cols-[1.08fr_0.92fr]">
        <section className="panel relative hidden overflow-hidden p-10 lg:flex lg:flex-col lg:justify-between lg:p-12">
          <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-solar-gold/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-solar-cyan/10 blur-3xl" />

          <div className="relative flex items-center gap-3">
            <HelioLogo className="h-12 w-16" />
            <div>
              <p className="text-lg font-bold tracking-tight">HELIO</p>
              <p className="text-[11px] tracking-[0.22em] text-solar-muted uppercase">
                Solar intelligence
              </p>
            </div>
          </div>

          <div className="relative max-w-lg">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-solar-gold/25 bg-solar-gold/10 px-3 py-1.5 text-xs font-medium text-solar-gold">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-solar-mint" />
              Live plant telemetry
            </div>
            <h1 className="text-5xl leading-[1.05] font-bold tracking-tight text-white">
              Your roof,
              <br />
              <span className="bg-gradient-to-r from-solar-gold via-solar-amber to-solar-mint bg-clip-text text-transparent">
                in real time.
              </span>
            </h1>
            <p className="mt-5 max-w-md text-base leading-relaxed text-solar-muted">
              Monitor generation, battery health, household load and grid flow
              from a single calm dashboard.
            </p>

            <div className="mt-10 grid grid-cols-3 gap-3">
              {[
                { icon: BoltIcon, label: "Generation", value: "Live" },
                { icon: ChartIcon, label: "Insights", value: "24 / 7" },
                { icon: LeafIcon, label: "Impact", value: "CO₂" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="panel-soft p-4 transition-colors hover:border-solar-gold/30"
                >
                  <item.icon className="h-5 w-5 text-solar-gold" />
                  <p className="mt-3 text-sm font-semibold text-white">
                    {item.value}
                  </p>
                  <p className="text-[11px] text-solar-muted">{item.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative mt-10 flex h-40 items-end gap-1.5 overflow-hidden rounded-2xl border border-white/[0.06] bg-[#071321]/60 p-4">
            {Array.from({ length: 28 }).map((_, index) => {
              const height = 22 + Math.round(58 * Math.abs(Math.sin(index * 0.72)));
              return (
                <div
                  key={index}
                  className="flex-1 rounded-t-sm bg-gradient-to-t from-solar-gold/20 to-solar-gold/80"
                  style={{ height: `${height}%`, opacity: 0.35 + (index % 5) * 0.13 }}
                />
              );
            })}
          </div>
        </section>

        <section className="panel rise-in flex flex-col justify-center p-7 sm:p-10">
          <div className="mb-8">
            <div className="mb-7 flex lg:hidden">
              <HelioLogo className="h-11 w-14" />
            </div>
            <p className="text-xs font-semibold tracking-[0.22em] text-solar-gold uppercase">
              Welcome back
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
              Sign in to Helio
            </h2>
            <p className="mt-2 text-sm text-solar-muted">
              Use the account connected to your solar plant.
            </p>
          </div>

          <LoginForm />

          <div className="mt-8 flex items-center gap-3 border-t border-white/[0.07] pt-6 text-xs text-solar-muted">
            <LockIcon className="h-4 w-4 shrink-0" />
            Encrypted session · Asia/Manila time zone
            <a href="/legacy" className="ml-auto text-solar-cyan hover:underline">
              Legacy tablet view
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
