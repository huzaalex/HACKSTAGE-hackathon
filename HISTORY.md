# Project history

This file records the work done on Stream Snipe during one long working session with Claude Code (an AI coding assistant), from the evening of 12 December 2026 to the early morning of 13 December 2026. It stops where preparation of the demo video began.

Times are Romanian local time (UTC+2). Commit hashes are the ones pushed to `main` at the time; the history of `main` was rewritten and then restored during the session (see 21:13), so copies of some older commits also appear under other ids.

## Starting point

Before the session, the repository already held the backend (campaign engine, ranking, budget allocation, simulation, API), a full year of simulated music charts with five market metrics, and the first version of the dashboard.

## 12 December

### 19:32 · Run the app
The app was already running on `http://localhost:3000`. `/` and `/api/campaign` answered normally.

### 19:39 · Landing page polish (six tasks)
- Navbar brand changed to "Stream Snipe" and the "For Nibiru x Beach, Please!" subtitle removed.
- Navigation links truly centred in the bar; the green status dots removed.
- Hero: old texts removed, new headline, content and the "SEE THE MARKET" button centred.
- Liquid-glass navigation bar.

### 19:56 · Broken dev server
Every route with a country code (`/api/countries/[code]/...`) returned HTTP 500. The cause was not the code: the Next.js static paths worker failed to start (`STATUS_DLL_INIT_FAILED`, a Windows resource limit). The dev server was restarted and the routes recovered.

### 20:14 · "Road to 150,000" removed, editable tourist target
- The "Road to 150,000" title and its subtitle were removed everywhere.
- New **Foreign visitors target** field, first in *Campaign setup*: applied as you type, saved 0.4 s after the last key, arrow keys change it by 1,000. Stored in a new `Campaign.touristTarget` column, which all screens read.
- The target does not split the budget: the total budget stays a separate input.
- 61 tests passing. Pushed as `d19b8be6`.

### 20:36 · First hero intro
A cinematic intro on every page load: two comets cross the screen and form an X, then a line runs along the title before the page lights up. At the team's request the comet trails were then drawn with the same WebGL fluid as the cursor trail on the title.

### 20:57 · First README rewrite
The intro and a new README (quick start for Windows and Mac, `.env` keys, engine formulas, data provenance labels, project layout, API example, troubleshooting) were pushed as `bc830367`. The team name (SMAR) was then edited on GitHub (`096e015d`).

### 21:13 · Contributors list
The team asked for GitHub to list only Rareshyz and huzaalex as contributors. The history of `main` was rewritten to remove the AI co-author lines (`09f2c359`), then again to credit huzaalex instead (`357d103d`). At the team's request everything was then restored to `096e015d`, exactly as it was before.

### 22:11 · AI strategy error
**Generate country strategy** showed "Unexpected server error". The call to Gemini had hung for 5 minutes until Node cut it off (`HeadersTimeoutError`). The call now has a 3-minute limit, with clear messages for a timeout and for a network error.

### 23:10 · Real YouTube creators everywhere
The *Creators* tab already showed real channels from the YouTube Data API (marked `VERIFIED_API`). The market overview and the AI strategist still used the demo creators; a new `bestCreators()` function makes them use the real ones when a market has any.

### 23:14 · Instagram and TikTok: research
Neither offers what YouTube does. Instagram's Graph API (Business Discovery) gives real data only for a username you already know, and needs a Meta app and review. TikTok's Research API is for academic researchers only, and its creator marketplace for approved partners.

### 23:57 · Two analytics charts removed
The CPA chart ("Spain beat its CPA by 10%…") and the strategy scatter chart were removed from *Analytics*; four charts remain.

## 13 December

### 00:13 · Push
The timeout fix, the real creators and the chart removal were pushed as `f474f070`.

### 00:27 · New hero title
**FROM STREAMS TO THE BEACH**, with "THE BEACH" in green. Pushed as `3212409d`.

### 00:44 · TikTok and Instagram creators, better YouTube creators
- TikTok and Instagram creators are found by Gemini with Google Search grounding and shown in the same list as YouTube, clearly marked as estimates.
- YouTube creators must have at least 1,000 subscribers or at least 500 average recent views.
- 76 tests passing (15 new; Gemini is mocked, so tests use no quota).
- Known limit: the Gemini key in use returned `429` (quota) for every search request, so until billing is enabled the panel shows only YouTube creators and a clear message.
- Pushed as `cc08b19a`.

### 01:09 · Festival-drop intro
The intro became a festival drop: lasers on a 140 BPM beat, pulsing comets, an impact flash with sparks, confetti. It was replaced by the next version.

### 01:24 · Liquid-glass sniper-scope intro
The current intro, about 5 seconds:
1. **Search:** a liquid-glass scope sweeps the dark screen.
2. **Lock:** it tightens and settles exactly on the centre of the "Stream Snipe" title.
3. **Shot:** a white flash with a green edge, a shockwave and a short shake (no weapon imagery).
4. **Ignite:** the light opens out to the page, which is then identical to the page without the intro.

Skip, Esc, reduced motion, background tabs and an 8-second failsafe all end it. It was checked frame by frame on desktop and mobile, with zero console errors and 60 fps in the production build. Pushed as `1c111747`.

### 02:02 · Second README rewrite
A full rewrite for judges and developers: pitch and badges, screenshots, a two-minute demo walkthrough, architecture diagrams, every engine step, data honesty, tests, troubleshooting. Seven screenshots were added in `docs/images/`. Pushed later as `4966d095`.

## Kept out of the repository

Up to this point, these were left out of the commits on purpose:
- the local `.env.example`, because it holds real API keys;
- `prisma/dev.db`, because it holds data downloaded from YouTube;
- `prisma/test.db`, which the tests recreate;
- local `node_modules` changes, which would break the app on macOS.
