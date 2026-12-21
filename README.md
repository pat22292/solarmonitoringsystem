# Helio — Watch your sun

A Next.js 16 solar monitoring web app for the Siseli / Solis cloud API. It signs in with the
documented open-API signature flow, stores the session in an httpOnly cookie,
and renders live station, device, and telemetry data in a Deye-style interface.

## Features

- Server-side login against `POST /apis/login/account`
  - AES/MD5 app-secret derivation and HMAC/SHA256 + MD5 request signing
  - Raw passwords are MD5-hashed automatically; 32-character hashes are sent as-is
- Signed, httpOnly session cookie (no tokens exposed to the browser)
- Access tokens refresh automatically with the refresh token, so users stay
  signed in until the refresh token itself expires
- Live dashboard powered by:
  - `POST /apis/station/list`
  - `POST /apis/device/list`
  - `GET /apis/remote/device/state/latest?dataSource=1`
- Auto-refresh every 30 seconds plus a manual refresh button
- Optional calm female voice warnings (with chimes) for low harvest, a battery
  that cannot support heavy loads, an upcoming load shutdown, and a once-a-day
  3 PM urgent check
  - Battery-discharge warnings stay quiet overnight when PV is zero and resume
    at 7 AM local time
- Custom voice notifications with live values: new users get three starter
  presets (battery capacity, latest load consumption, and battery at 25%), and
  the Conditions panel/tour explains the `+ PV kW`, `+ Battery %`,
  `+ Battery kW`, `+ Battery status`, `+ Load kW`, `+ Grid kW`, `+ Grid status`,
  and `+ Time` buttons. Units ("percent", "kilowatts") are spoken
  automatically, so they should not be typed after a live value.
- Generation overview, energy-flow diagram with a fullscreen focus mode, live
  metric cards, generation summary, inverter status, and a raw telemetry table
- Current month and lifetime savings calculated from energy and an editable rate
  - This month's savings is estimated as `(daily PV generation × billing-cycle days + this month's PV generation) × 90% × energy rate`, where the cycle length is anchored to the install date (DU-style billing period) instead of a fixed 30 days
  - Lifetime earnings is estimated as `daily PV generation × days since install × 90% × energy rate` (average projection from today's generation)
  - Battery discharge is read from the station summary when present, then from
    the dedicated `batteryPack/disCharge/monthly` dashboard series. If neither
    reports it, load that is not solar and not imported from the grid is
    attributed to evening battery use
  - The monthly card shows the solar and battery/evening shares separately,
    with an on-screen note that the figure is an estimate
  - The plant's configured rate is the first-login default
  - Rate overrides are stored per station in `localStorage`, not on the server
- Logout through `POST /apis/login/logout`
- A separate `/legacy` client for old Android tablets (tested target: Android 5.x WebView)
  - Raw HTML, plain CSS, and ES5 JavaScript — no React, Next.js client bundle, or Tailwind
  - Same server-side API proxy and httpOnly session, so no secrets reach the tablet
  - Live metrics, a modern-style animated energy-flow diagram with live status captions and fullscreen focus mode, status, telemetry, voice/chime alerts, alert settings, manual refresh, and logout

## Legacy tablet view

Next.js 16 officially targets Chrome 111+ / Safari 16.4+, and Tailwind 4 emits CSS layers that Android 5.x WebViews ignore. Instead of downgrading the main app, open:

```
http://<this-server>:3000/legacy
```

The page contains no Next.js client scripts; it only loads `/legacy/legacy.css` and `/legacy/legacy.js`, and talks to `/api/legacy/login`, `/api/legacy/state`, and `/api/legacy/logout`. The server still performs all signed Siseli API calls.

Voice alerts remain opt-in: tap **Enable spoken alerts** once on the tablet. If the old browser has no `speechSynthesis`, the page automatically switches to chime-only alerts but still shows every alert message on screen. Keep the page open for the 2-minute, 10-minute, and 3 PM checks to run.

> If you serve the production build over plain HTTP on a LAN, the `Secure` session cookie will not be stored by the tablet. Use HTTPS, or run `npm run dev` for local LAN testing.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You will be redirected to
the sign-in page. Use the account credentials from your API document.

## Environment

Settings are in `.env.local` (ignored by git). A template is provided at
`.env.example`.

| Variable | Purpose |
| --- | --- |
| `SOLAR_API_BASE` | API base URL, defaults to `https://solar.siseli.com/apis` |
| `SOLAR_APP_ID` | Open API application ID |
| `SOLAR_APP_SECRET_ENCRYPTED` | Encrypted application secret from the API document |
| `SOLAR_TIME_ZONE` | Header time zone, defaults to `Asia/Manila` |
| `SESSION_SECRET` | Secret used to sign the local session cookie |
| `NEXT_PUBLIC_ADSENSE_CLIENT_ID` | Optional AdSense publisher ID (`ca-pub-…`) |
| `NEXT_PUBLIC_ADSENSE_DASHBOARD_SLOT` | Optional ad slot ID for the dashboard |
| `NEXT_PUBLIC_ADSENSE_LEGACY_SLOT` | Optional ad slot ID for the legacy tablet |

> Generate a fresh random `SESSION_SECRET` before deploying.

## Google AdSense (optional)

Ad support is wired but inactive by default. To enable it:

1. Copy the AdSense variables from `.env.example` into `.env.local` and fill in
   the publisher ID and one slot ID per surface (dashboard, legacy tablet).
2. Replace the commented example in `public/ads.txt` with your real line, e.g.
   `google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0`.
3. Rebuild (`npm run build`) — `NEXT_PUBLIC_` values are inlined at build time.

The loader (`next/script`) and the responsive ad units render nothing while the
publisher ID or slot ID is missing. Ads are prepared for the signed-in dashboard
and the legacy tablet dashboard only; the login page stays ad-free. Add your own
consent/privacy flow before serving visitors in regions that require consent.

## Scripts

```bash
npm run dev     # development server
npm run build   # production build
npm run start   # production server
npm run lint    # ESLint
```

## Notes

- All upstream API calls happen on the server; the app secret and access token
  are never sent to the browser.
- Telemetry field names are mapped through `lib/dashboard.ts` so the UI keeps
  working if the API adds or renames fields.
- The dashboard reads live data at request time with Cache Components enabled.
- Voice alerts are opt-in: click **Enable voice** in the dashboard header once
  per page load, because browsers require a user gesture before audio or speech
  can play. The dashboard tab must stay open for the 2-minute, 10-minute, and
  3 PM checks to run. The 3 PM check uses `SOLAR_TIME_ZONE` (`Asia/Manila` by
  default), and picks the best available female English voice; if the browser
  has none, it falls back to its default English voice. The `harvestLow`
  announcement is only allowed from 7:00 AM to 4:59 PM in that time zone; zero
  harvest at night is treated as normal.
