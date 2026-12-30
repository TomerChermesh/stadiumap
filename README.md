<p align="center">
  <a href="https://stadiumap.tomerchermesh.com"><img src="docs/banner.jpg" alt="Stadiumap: your football stadiums passport" width="100%"></a>
</p>

<p align="center">
  <a href="https://stadiumap.tomerchermesh.com"><img src="https://img.shields.io/badge/live-stadiumap.tomerchermesh.com-10b981?style=flat-square&labelColor=0f172a" alt="Live site"></a>
  <img src="https://img.shields.io/badge/React_18-TypeScript-34d399?style=flat-square&labelColor=0f172a" alt="React 18 and TypeScript">
  <img src="https://img.shields.io/badge/Gemini-AI_insights-a78bfa?style=flat-square&labelColor=0f172a" alt="Gemini">
  <img src="https://img.shields.io/badge/Cloudflare-Pages-3b82f6?style=flat-square&labelColor=0f172a" alt="Cloudflare Pages">
</p>

**Stadiumap** is a football stadiums passport. Explore stadiums on a dark world map, tap a pin to see which ground it is, dive in for photos, facts and AI-written history, and mark the ones you've visited. Every visit becomes a stamp in a real-looking passport, sorted by continent and country, and your collection and syncs across devices when you sign in with Google.

**[→ Open Stadiumap](https://stadiumap.tomerchermesh.com)**

## Screenshots

<p align="center">
  <img src="docs/screenshots/map-overview.jpg" alt="World map with featured stadiums. Visited ones are green, and a tapped pin shows the Maracanã with its visit count, Add visit and Dive in." width="100%">
  <br><sub><b>The world map.</b> Visited stadiums turn green. Tap a pin to see which ground it is, then dive in for the full card.</sub>
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/stadium-details.jpg" alt="Old Trafford card: marked as visited with a visit counter set to 7, plus capacity, home team and a short history by Gemini"></td>
    <td width="50%"><img src="docs/screenshots/visited-passport.jpg" alt="Passport data page with stamps and visits per continent, next to the Most visited top five"></td>
  </tr>
  <tr>
    <td><sub><b>Stadium details.</b> Mark a stadium as visited and set how many times you've been. Plus a photo, capacity, home teams and a short history from Gemini.</sub></td>
    <td><sub><b>Your passport.</b> The data page counts stamps and visits per continent, next to your five most visited stadiums.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/passport-stamps.jpg" alt="Passport pages for England and Spain with ink stamps; repeat visits show a pen-circled count such as ×7"></td>
    <td><img src="docs/screenshots/ai-scan.jpg" alt="Map of northern England with stadiums discovered by the AI scan"></td>
  </tr>
  <tr>
    <td><sub><b>Stamps.</b> One stamp per stadium, page by page per country. Repeat visits get a count in pen beside the stamp.</sub></td>
    <td><sub><b>AI discovery.</b> Zoom into any region and Stadiumap scans it for stadiums, adding them to the map as it finds them.</sub></td>
  </tr>
</table>

## Features

- **🗺️ Interactive world map:** Leaflet on Esri's dark basemap. When zoomed out you see the world's iconic stadiums, and zooming in reveals everything else.
- **🔎 AI stadium discovery:** once you zoom in far enough (level 6 and up), the visible area is sent to Gemini, which returns the stadiums inside it. Requests are debounced, cached per area, and deduplicated by distance, so the same ground never appears twice.
- **💬 Search:** filters by stadium, city or home team. If a stadium isn't on the map yet, Gemini looks it up and adds it.
- **📸 Stadium cards:** a photo from Wikipedia (with a satellite view as a fallback), location, capacity and home teams.
- **✨ Gemini insights:** a short, atmospheric history of every stadium plus a "Did you know?" fact.
- **📍 Tap, then dive in:** the first tap on a pin shows the stadium's name and city; a second tap (or **Dive in**) flies to it and opens the full card. Prefer one tap? Switch to **Open right away** in Settings.
- **🔢 Visit counts:** record how many times you've been to each stadium, older trips included, and add a visit whenever you go back. Counts can be turned off in Settings; they stay saved.
- **🛂 Stadium passport:** every visited stadium is an ink stamp in a passport booklet, with a data page (stamps and visits per continent), a **Most visited** top five, and one page per country. Repeat visits get a pen-circled count beside the stamp. Every stamp is filed under a real country and continent, from the country name or, when that's missing, the stadium's coordinates. Jump between continents and countries from the bar above it, and tap a stamp to fly to that stadium.
- **🖼️ Visits from photos:** pick photos from match days and each one is dated and put at its stadium. The date and place come from the photo's metadata; when a phone has stripped the location (most do when a website opens a photo), Gemini looks at the picture itself. Photos from the same stadium on the same day become one visit, and visits you'd already counted get their dates filled in rather than counted twice. You check every visit before it's added.
- **📅 Your visits:** each stadium card lists your dated visits, with the match and photos. Add a date by hand, edit the match, or add photos from that card.
- **🗂️ Album:** every match-day photo, newest visit first, next to the passport. Photos are shrunk in the browser and kept there (IndexedDB); for signed-in users they're also stored in the cloud, so they show on every device. Photo locations are never stored.
- **📤 Share:** send your totals (stadiums, countries and visits) to a friend on WhatsApp, Telegram or anything your phone's share sheet offers, with a link that opens with a proper preview card.
- **👤 Profiles and sync:** start without an account using local profiles saved in the browser. Sign in with Google to sync visits to the cloud. On first sign-in, your local visits are merged in.
- **📱 Responsive:** a sidebar on desktop and a compact layout on mobile.

## How it works

```text
React app (Vite)                       /api/* (one router, two runtimes)
├─ Leaflet map + UI         ──fetch──▶ server/router.ts
├─ localStorage profiles                ├─ POST /api/gemini          → Gemini (scan, search, insights)
└─ Google Identity Services             ├─ POST /api/stadium-image   → Wikipedia, satellite fallback
                                        ├─ POST /api/reverse-geocode → OpenStreetMap Nominatim
                                        ├─ POST /api/auth/google     → verify Google token, set cookie
                                        ├─ GET  /api/me · PUT /api/visits → Neon Postgres
                                        └─ GET  /api/config · POST /api/auth/logout
```

- The **API lives in `server/`** and runs unchanged in two places: in **Cloudflare Pages Functions** in production (`functions/api/[[path]].ts`), and as **Vite middleware** during `npm run dev`. There's no separate backend to run locally.
- **The Gemini key never reaches the browser.** All AI calls go through `/api/gemini`, which uses structured JSON schemas and caps the length of its input.
- **Photos** are re-encoded as small JPEGs in the browser, which drops their metadata (location included) before anything is stored. Cloud copies are kept per user (`u/<google id>/…` in R2), served only to that user, and deleted with the account.
- **Sessions** are HMAC-signed, `HttpOnly`, `Secure`, `SameSite=Lax` cookies. Every write requires a JSON body, which blocks cross-site form posts, and a strict Content-Security-Policy is set in `public/_headers`.

## Tech stack

| Layer | Tools |
| :- | :- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Leaflet + react-leaflet, lucide-react |
| AI | Google Gemini via `@google/genai` (server-side only) |
| Backend | Cloudflare Pages Functions, Web Crypto sessions, `jose` for Google ID-token verification |
| Data | Neon serverless Postgres for accounts; `localStorage` for local profiles |
| Map and media | Esri basemaps, Wikipedia REST API, OpenStreetMap Nominatim |

## Run locally

**Prerequisites:** Node.js 20+

```bash
git clone https://github.com/TomerChermesh/stadiumap.git
cd stadiumap
npm install
# create a .env file with the variables below
npm run dev
```

| Variable | Needed for | Notes |
| :- | :- | :- |
| `API_KEY` | AI discovery, search and insights | A Gemini API key |
| `GOOGLE_CLIENT_ID` | Google sign-in | An OAuth 2.0 web client ID |
| `DATABASE_URL` | Cloud sync | A Neon Postgres connection string |
| `SESSION_SECRET` | Cloud sync | A long random string used to sign session cookies |
| `EMAIL_API_TOKEN`, `CF_ACCOUNT_ID`, `FEEDBACK_TO`, `FEEDBACK_FROM` | An email for each feedback note | Cloudflare Email Sending: a token that can send email, the account ID, the address to notify and a sender on a domain set up for sending. Notes are saved in Neon either way |

Only `API_KEY` is needed to explore the map. Without the other three, the app runs with local profiles only and hides Google sign-in.

<details>
<summary><b>Database table</b></summary>

Accounts live in a `users` table:

```sql
CREATE TABLE users (
  google_sub  text PRIMARY KEY,
  email       text,
  name        text,
  picture     text,
  visited     jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
```

Notes from the feedback form go to a `feedback` table, which the API creates on first use:

```sql
CREATE TABLE feedback (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  message    text NOT NULL,
  stadium    text,          -- the stadium open on the map, if any
  sender     text NOT NULL  -- salted hash of IP + day, only for rate limiting
);
```

Read them with `SELECT * FROM feedback ORDER BY created_at DESC` in the Neon console.

</details>

## Deploy

Stadiumap is deployed on **Cloudflare Pages**:

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Functions:** picked up automatically from `functions/`
- **Environment variables:** set the four variables above in the Pages project settings
- **Photos in the cloud (optional):** create an R2 bucket and bind it to the Pages project as `PHOTOS`. Without it, photos stay in each browser.

## Project structure

```text
App.tsx                 Main app: map, sidebar, search, stadium panel
components/             UI pieces: auth modal, visited list, logo, flags, map controller
services/               Client-side calls to /api plus helpers (images, geocoding, flags)
server/                 The API: router, Gemini, accounts, sessions, images, geocoding
functions/api/          Cloudflare Pages Functions entry, which forwards to server/router.ts
shared/                 Code used by both client and server (stadium catalog, visit upgrades)
constants.ts            The featured stadiums shown at world zoom
scripts/                One-off maintenance scripts
```

## Credits

Map tiles © [Esri](https://www.esri.com) and its partners and © OpenStreetMap contributors · Stadium photos from [Wikipedia](https://www.wikipedia.org) · Geocoding by [Nominatim](https://nominatim.org) · AI by [Google Gemini](https://ai.google.dev)

---

<p align="center"><sub>Built by <a href="https://tomerchermesh.com">Tomer Chermesh</a> · <a href="https://buymeacoffee.com/tomerchermesh">Buy me a coffee</a></sub></p>

## License

Copyright © 2026 Tomer Chermesh. All rights reserved. The code is published so you can read it and see how the project is built. It may not be copied, reused or deployed without permission. See [LICENSE](LICENSE).
