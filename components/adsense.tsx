"use client";

import Script from "next/script";
import {
  adsenseClientId,
  adsenseScriptSrc,
  adsenseSlot,
  type AdSlotKey,
} from "@/lib/adsense";

/** Loads the AdSense library once on the dashboard, only when configured. */
export function AdSenseLoader() {
  const src = adsenseScriptSrc();
  if (!src) return null;

  return (
    <Script
      id="helio-adsense-loader"
      src={src}
      strategy="afterInteractive"
      crossOrigin="anonymous"
    />
  );
}

/** A responsive ad unit. Renders nothing until both client and slot are set. */
export function AdSlot({
  slotKey,
  className = "",
}: {
  slotKey: AdSlotKey;
  className?: string;
}) {
  const client = adsenseClientId();
  const slot = adsenseSlot(slotKey);
  if (!client || !slot) return null;

  // The guard keeps client-side navigations from pushing the same unit twice.
  const push = `(function(){var el=document.querySelector('ins[data-ad-slot="${slot}"]');if(el&&!el.getAttribute('data-adsbygoogle-status')){(window.adsbygoogle=window.adsbygoogle||[]).push({});}})();`;

  return (
    <aside className={`panel-soft p-4 ${className}`} aria-label="Advertisement">
      <p className="text-[10px] font-semibold tracking-[0.16em] text-solar-muted uppercase">
        Advertisement
      </p>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={client}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
      <Script id={`helio-adsbygoogle-${slotKey}`} strategy="afterInteractive">
        {push}
      </Script>
    </aside>
  );
}
