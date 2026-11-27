# Helio — Solar Monitoring Web App

A Next.js 16 dashboard for the Siseli / Solis cloud API. It signs in with the
documented open-API signature flow, stores the session in an httpOnly cookie,
and renders live station, device, and telemetry data in a Deye-style interface.

## Features

- Server-side login against `POST /apis/login/account`
  - AES/MD5 app-secret derivation and HMAC/SHA256 + MD5 request signing
  - Raw passwords are MD5-hashed automatically; 32-character hashes are sent as-is
- Signed, httpOnly session cookie (no tokens exposed to the browser)
- Live dashboard powered by:
  - `POST /apis/station/list`
  - `POST /apis/device/list`
  - `GET /apis/remote/device/state/latest?dataSource=1`
- Auto-refresh every 30 seconds plus a manual refresh button
- Optional calm female voice warnings (with chimes) for low harvest, a battery
  that cannot support heavy loads, an upcoming load shutdown, and a once-a-day
  3 PM urgent check
- Generation overview, energy-flow diagram, live metric cards, generation
  summary, inverter status, and a raw telemetry table
- Logout through `POST /apis/login/logout`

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
| `DEMO_ACCOUNT` | Optional pre-filled account on the login form |

> Generate a fresh random `SESSION_SECRET` before deploying.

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
  has none, it falls back to its default English voice.
