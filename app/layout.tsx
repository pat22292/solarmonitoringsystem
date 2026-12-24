import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const SITE_URL = "https://solarmonitoringsystem.vercel.app";
const SITE_TITLE = "Helio · Watch your sun";
const SITE_DESCRIPTION =
  "Watch your sun with live solar generation, battery, load and grid telemetry from your Siseli solar station — plus custom voice alerts.";
const OG_IMAGE = "/helio-og.png";
const OG_IMAGE_ALT = "Helio solar monitoring system — your roof, in real time";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s | Helio",
  },
  description: SITE_DESCRIPTION,
  applicationName: "Helio Solar Monitoring System",
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Helio · Solar Monitoring System",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: OG_IMAGE_ALT }],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [{ url: OG_IMAGE, alt: OG_IMAGE_ALT }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
