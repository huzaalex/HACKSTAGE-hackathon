# Stream Snipe

**Where should the next euro go?** Campaign intelligence that brings foreign visitors to the *Beach, Please!*
festival. Built for **Nibiru** at **HACKSTAGE**.

![Next.js 16](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Prisma + SQLite](https://img.shields.io/badge/Prisma-SQLite-2d3748?logo=prisma)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind-4-38bdf8?logo=tailwindcss&logoColor=white)
![Tests](https://img.shields.io/badge/tests-76%20passing-00c853?logo=vitest&logoColor=white)

![Stream Snipe landing page](docs/images/hero.jpg)

Every week until the festival on **5 September 2027**, Stream Snipe:

1. ranks **14 European markets**;
2. recommends how to split the weekly budget between them;
3. simulates what the money brings in;
4. learns from the result and does it again.

Real YouTube creators, music-chart signals and an AI strategist turn each market into a plan the team can act on.
Every number on screen says where it comes from.

The app runs without any API keys. Clone it, run two commands, and the full demo works.

---

## Contents

- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [A two-minute demo](#a-two-minute-demo)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Architecture](#architecture)
- [How the engine works](#how-the-engine-works)
- [Data honesty](#data-honesty)
- [The intro](#the-intro)
- [Testing and quality](#testing-and-quality)
- [Project layout](#project-layout)
- [API](#api)
- [Scripts](#scripts)
- [Troubleshooting](#troubleshooting)
- [Credits](#credits)

---

## Highlights

- **Explainable.** Each rank change is split into two parts: the weights moved, or the market performed. Each
  budget line says why it got its share.
- **Strategy first, evidence later.** The ranking starts 80% strategic and ends 80% results-driven, so early
  estimates give way to what the campaign actually delivers.
- **Honest data.** Every value carries one of five provenance labels, from `VERIFIED_API` to `SIMULATED`. Demo data
  is never passed off as fact, and the demo artists have invented names.
- **Replayable.** The simulation is seeded. A reset replays exactly the same weeks, so a demo always tells the same
  story.
- **Real creators.** The YouTube Data API finds real YouTube channels per market. Gemini with Google Search
  estimates TikTok and Instagram creators. Each creator is scored for audience, genre and festival fit, with a
  localized outreach draft.
- **One target, everywhere.** The foreign visitors target is stored in one place. It drives the progress bar, the
  pace chart, the week summary and the AI briefs.

---

## Screenshots

| Campaign overview | Market ranking |
|---|---|
| ![Campaign overview: visitors so far against the target, budget and weekly budget](docs/images/overview.jpg) | ![Market ranking: 14 markets with strategic and performance scores](docs/images/ranking.jpg) |
| **Campaign simulator** | **Analytics** |
| ![Campaign simulator: advance week by week and read the week summary](docs/images/simulator.jpg) | ![Analytics: bump chart of ranks over time](docs/images/analytics.jpg) |

---

## A two-minute demo

1. Run `npm run dev` and open http://localhost:3000. Watch the intro, or press **Esc**.
2. **Overview.** Foreign visitors so far against the target, the remaining budget and this week's budget. Each
   figure has a label that says where it comes from.
3. **Market ranking.** Click any market to open its intelligence file. It has five tabs: **Overview**, **Music**,
   **Budget**, **Creators & outreach** and **AI strategy**.
4. **Campaign simulator.** Click **Confirm recommendation**, then **Advance to next week**, or press **Play** to run
   several weeks. The ranking, budgets and week summary update after every week.
5. **Analytics.** The bump chart shows how markets climb and fall. The pace chart shows whether the campaign is on
   track for the target.
6. **Reset.** Same seed, same campaign: the replay is identical.
7. With API keys (optional): in a market's **Creators & outreach** tab, click **Generate outreach message**. In
   **AI strategy**, click **Generate country strategy**.

Change the target, the total budget or the dates in **Campaign setup** (in the simulator). Change the weights in
**Settings**. Every view follows.

---

## Quick start

You need **Node.js 20.9 or newer** (22 LTS recommended).

```bash
git clone https://github.com/huzaalex/HACKSTAGE-hackathon.git
cd HACKSTAGE-hackathon
npm install
```

Create your `.env` from the template:

```bash
cp .env.example .env        # macOS / Linux
copy .env.example .env      # Windows
```

Create the database, seed the demo data and start the app:

```bash
npm run setup               # creates prisma/dev.db and loads the demo data
npm run dev                 # http://localhost:3000
```

Without keys, creators are simulated and the AI features say they are not configured. See
[Configuration](#configuration) to turn them on.

- **On macOS** you can double-click `Deschide Stream Snipe.command`. It installs the dependencies on the first run,
  starts the app and opens the browser.
- **After you pull new changes,** run `npx prisma generate`. If `prisma/schema.prisma` changed, also run
  `npm run setup`.
- **To start over,** run `npm run db:reset`. It deletes `prisma/dev.db` and seeds it again.

---

## Configuration

All keys go in `.env`. They are used only on the server and never reach the browser.

| Variable | Default | What it does |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | SQLite file, relative to `prisma/schema.prisma` |
| `YOUTUBE_API_KEY` | empty | YouTube Data API v3 key for live creator discovery. Empty means simulated creators |
| `YOUTUBE_CACHE_TTL_HOURS` | `24` | How long YouTube results stay cached before they are fetched again |
| `LLM_PROVIDER` | `gemini` | `gemini` or `anthropic`. Used by the strategist and outreach |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | empty / `gemini-flash-latest` | Gemini credentials and model. Also used for TikTok and Instagram discovery, whatever `LLM_PROVIDER` is |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | empty / `claude-opus-5-5` | Claude credentials and model |

Without a key for the chosen provider, the strategist returns `503` and outreach falls back to an English template.

To check your keys, make one real call to each AI feature:

```bash
npx tsx --env-file=.env scripts/llm-smoke.ts PL
```

> **Never commit `.env` or real keys.** `.env` is in `.gitignore`. Keep only empty values in `.env.example`.

---

## Architecture

```mermaid
flowchart LR
  UI["Browser<br/>React 19 dashboard"] -->|JSON| API["Route handlers<br/>src/app/api"]
  API --> SVC["Services<br/>src/lib/services"]
  SVC --> ENG["Pure engine<br/>src/lib/domain"]
  SVC --> DB[("SQLite<br/>via Prisma")]
  SVC --> YT["YouTube Data API v3"]
  SVC --> AI["Gemini or Claude"]
```

- **Route handlers** are thin. They validate the input with Zod and return `{ ok, data }` or `{ ok, error }`.
- **Services** load from the database, call the engine and save the results. YouTube and web-search results are
  cached in the database. AI calls have a timeout and return a clear error when they fail.
- **The engine** is pure TypeScript with no database access and no network. Every formula is unit tested.

The weekly loop:

```mermaid
flowchart LR
  R["Rank the markets"] --> B["Recommend a budget split"]
  B --> C["Confirm it or edit it"]
  C --> S["Simulate the week"]
  S --> P["Results update the performance score"]
  P --> R
```

---

## How the engine works

All the logic lives in `src/lib/domain/`. Every parameter below is a campaign setting that you can change in
**Settings**.

### 1. Strategic score

Each market has three scores from 0 to 100: **potential**, **accessibility** and **lineup fit**. The strategic
score is their weighted sum. The default weights are 40% potential, 30% accessibility and 30% lineup fit.

### 2. Performance score

After each simulated week, four cumulative results are normalized across markets (min–max, 0–100):
acquisitions, tourists, revenue and efficiency (acquisitions per euro). By default each counts for 25%.

### 3. Ranking

```
score = w × strategic + (1 − w) × performance
```

The weight `w` moves linearly from **0.8** at the start of the campaign to **0.2** at the end. Early weeks trust
the strategy. Late weeks trust the results. Exact ties share a rank (1, 1, 3). Each rank change is split into the
part caused by the weight shift and the part caused by performance.

### 4. Budget allocation

```
weight = (score / 100)^α × (median CPA / CPA)^β
```

- **α** grows from 1 to 2 over the campaign. Early weeks spread the budget. Late weeks focus on the winners.
- **β = 0.5** rewards cheap markets, but it does not send the whole budget to the lowest CPA.
- A water-filling step keeps every market between **3%** and **25%** of the weekly budget.

The weekly budget is the remaining budget spread evenly over the remaining days. A change to the total budget
updates the next weeks at once.

### 5. Simulation

```
acquisitions = spend / CPA × response
tourists     = acquisitions × 35%
revenue      = acquisitions × €150
```

`response` combines a fixed bias per market (±10%) and a weekly noise term (±15%). Both come from a seeded random
number generator, so the same seed always produces the same campaign.

### 6. Creator discovery

- **YouTube** (`VERIFIED_API`): live search per market, cached for `YOUTUBE_CACHE_TTL_HOURS`.
  - Score: `overall = 0.30·audience + 0.25·genre + 0.20·festival + 0.25·engagement`.
  - Channels whose market is only inferred from a regional search are multiplied by 0.8.
  - A channel is listed only if it has at least 1,000 subscribers **or** at least 500 average recent views
    (`MIN_SUBSCRIBERS` and `MIN_AVG_VIEWS` in `src/lib/domain/creator-score.ts`).
  - Hidden subscriber counts are shown as hidden.
- **TikTok and Instagram** (`AI_ESTIMATED`): Gemini searches the web with Google Search grounding. It returns the
  handle, approximate followers, niche and why the creator fits.
  - A creator is kept only if its handle looks real and its source URL is on a site Google actually returned. The
    others are removed and counted.
  - Score: `overall = (0.40·audience + 0.35·genre + 0.25·festival) × confidence`. The confidence factor is 0.9 (high),
    0.75 (medium) or 0.5 (low), so an uncertain estimate cannot lead the list.
  - Cached with the same TTL. **Refresh** updates both sources.
- **Outreach drafts** follow the platform: an email-style message for YouTube, a short direct message for TikTok and
  Instagram.

### 7. Music metrics

Each metric is computed per market over the whole chart window and scored from 0 to 100. Artists are weighted by
their annual streams. If a market has no stream counts, chart positions are used instead.

| Metric | Measures |
|---|---|
| Artist dominance | Share of the top 5 artists, plus the HHI concentration index |
| Local vs international | Share of streams by artists from the market itself |
| Cross-country popularity | Share of artists who chart in two or more markets |
| Market diversity | Entropy of artists and genres |
| Beach, Please! affinity | Lineup overlap and genre fit with the festival lineup |

---

## Data honesty

Every value in the API and the UI carries a provenance label:

| Label | Meaning |
|---|---|
| `VERIFIED_API` | Retrieved from an official API (YouTube Data API v3), with a timestamp |
| `USER_PROVIDED` | From the brief or entered by the team. The CPA values come from the brief, and the simulation never changes them |
| `CALCULATED` | Derived with a documented formula |
| `AI_ESTIMATED` | Estimated, not measured. The initial strategic scores are AI estimates; once you edit one, it becomes `USER_PROVIDED`. TikTok and Instagram creators are always AI estimates |
| `SIMULATED` | Demo data. Never presented as fact |

- **Simulated data.** Artists, charts, simulated creators and weekly results are `SIMULATED`. **The artist names
  are invented, so no real person gets made-up statistics.**
- **Assumptions.** The tourist share (35%) and the revenue per visitor (€150) are editable assumptions, not facts.
- **Data dictionary.** The full list is in [`data/DATA_DICTIONARY.md`](data/DATA_DICTIONARY.md).

**TikTok and Instagram creators are estimates from web search, not verified data.**

- **Source.** There is no official TikTok or Instagram API in the project, and nothing is scraped.
- **Display.** Follower counts are rounded to two significant figures and shown as approximate (`~120K`). The
  audience match always says *inferred*.
- **Key requirement.** Search grounding needs a Gemini key whose Google AI Studio project allows it; free keys
  usually need billing enabled.
- **Without it.** The panel shows the YouTube creators and explains why TikTok and Instagram are missing.

---

## The intro

| Search and lock | The shot |
|---|---|
| ![The scope locked on the title](docs/images/intro-lock.jpg) | ![The flash and the shockwave](docs/images/intro-shot.jpg) |

The landing page opens with a five-second intro:

1. A liquid-glass sniper scope searches the dark screen.
2. It locks on to the *Stream Snipe* title.
3. It "fires": an abstract flash of light and a shockwave, with no weapon imagery.
4. The light floods out to the page.

The page under it is never redrawn, so the page after the intro is exactly the page without it. The title is a
WebGL2 liquid-glass simulation that follows the cursor.

Skip the intro with the button or with **Esc**. It does not play if your system asks for reduced motion, or if the
tab opens in the background. Timings, scope size and flash strength are CSS variables, documented in
[`src/components/hero/README.md`](src/components/hero/README.md).

---

## Testing and quality

```bash
npm test             # 76 tests, on a throwaway prisma/test.db
npm run typecheck    # TypeScript strict mode
```

| Suite | Covers |
|---|---|
| `engine.test.ts` | Strategic scoring, calendar, budget pacing, ranking, ties and rank-change attribution, allocation bounds, seeded simulation |
| `integration.test.ts` | The services on a real SQLite database: campaign setup, weekly simulation, reset replay, music intelligence, YouTube discovery and its cache |
| `music-creators.test.ts` | Artist CSV parsing, momentum and festival fit, creator scoring, market metrics |
| `social-creators.test.ts` | TikTok and Instagram parsing, validation and caching, with Gemini mocked |

No test calls a real external API. Inputs are validated with Zod at every API boundary.

---

## Project layout

```
data/                   countries.csv (brief CPAs), SIMULATED artists, charts and creators, DATA_DICTIONARY.md
docs/                   API.md (endpoint contracts) and the README screenshots
prisma/                 schema.prisma, seed.ts, dev.db (demo database)
python/                 optional scripts that build chart data from Spotify chart downloads
scripts/                demo data generator, LLM smoke test, test runner
src/app/                Next.js app router: page, layout, global styles
src/app/api/**          thin route handlers: Zod in, { ok, data } out
src/components/
  hero/                 landing hero and the intro (replaceable; see hero/README.md)
  app/                  navbar, ticker, app shell
  overview/ ranking/ simulator/ analytics/ settings/ country/
                        dashboard sections and the per-market panel
  ui/                   liquid-glass type (WebGL2) and liquid-glass button
src/lib/domain/         pure engine: scoring, ranking, allocation, budget, calendar, outcomes, simulation,
                        market metrics, creator score, social creators, seeded RNG
src/lib/services/       database orchestration: campaign, countries, simulation, music, creators (YouTube,
                        TikTok, Instagram), LLM, strategist, outreach
src/lib/client/         browser store, API client, formatting
tests/                  Vitest: engine unit tests and database integration tests
```

**Stack:** Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, Prisma 6 with SQLite, Zod 4, Vitest,
WebGL2. AI through the Gemini API or the Anthropic SDK.

---

## API

Every route returns `{ ok: true, data }` or `{ ok: false, error: { code, message, details } }`. The full contracts
are in [`docs/API.md`](docs/API.md).

Run a full campaign loop from the terminal:

```bash
curl localhost:3000/api/campaign                                    # weeks to 5 Sep 2027, weekly budget
curl -X PATCH localhost:3000/api/campaign -H "content-type: application/json" \
     -d '{"totalBudget": 2000000}'                                  # the weekly budget follows
curl -X POST localhost:3000/api/allocations/recommend               # recommended split
curl -X POST localhost:3000/api/allocations/confirm -H "content-type: application/json" \
     -d '{"source":"RECOMMENDED"}'
curl -X POST localhost:3000/api/simulation/advance                  # simulate one week
curl localhost:3000/api/rankings                                    # see the markets move
curl -X POST localhost:3000/api/simulation/reset                    # same seed, same replay
```

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server on http://localhost:3000 |
| `npm run build` / `npm start` | Production build and server |
| `npm run setup` | Create the database schema and seed the demo data |
| `npm run db:reset` | Delete the database and seed it again |
| `npm test` | Run all tests on a throwaway `prisma/test.db` |
| `npm run typecheck` | TypeScript check, no output files |

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `EPERM` on `prisma db push` or `prisma generate` (Windows) | The running dev server locks the Prisma engine. Stop `npm run dev`, run the command, then start the server again. |
| A market panel shows `HTTP 500` | Restart `npm run dev`. On Windows a crashed dev worker can fail until the restart. |
| Prisma error about a missing column (for example `touristTarget`) | Your database is older than the schema. Run `npm run setup`. |
| TikTok and Instagram creators are missing | Your Gemini key cannot use Google Search grounding. The panel explains why; YouTube creators still work. |
| The intro does not play | Your system has *reduce motion* turned on, or the tab opened in the background. This is on purpose. |
| No liquid effect on the title | WebGL2 is not available. The title falls back to outlined text. |

---

## Credits

- **Components.** The liquid-glass type and the liquid-glass button are adapted from [21st.dev](https://21st.dev)
  components.
- **Hero photo.** A green duotone of an [Unsplash photo](https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3)
  (Unsplash License).
- **Team.** Built by the SMAR team for HACKSTAGE, for Nibiru and *Beach, Please!*.
