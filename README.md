# Stream Snipe

**Campaign intelligence for bringing foreign visitors to Beach, Please! festival.**
Built for Nibiru at HACKSTAGE.

Stream Snipe answers one question every week of the campaign: *where should the next euro of marketing go to bring
the most foreign visitors to the festival by 5 September 2027?* It ranks 14 European markets and recommends a weekly
budget split. Then it simulates the week, learns from the results and does it again. Every number says where it comes
from.

---

## Contents

- [What it does](#what-it-does)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [How the engine works](#how-the-engine-works)
- [Data honesty](#data-honesty)
- [Project layout](#project-layout)
- [API](#api)
- [Scripts](#scripts)
- [Troubleshooting](#troubleshooting)
- [Credits](#credits)

---

## What it does

| Area | What you get |
|---|---|
| **Market ranking** | 14 markets ranked by a blend of strategic fit and real campaign performance. Each rank change says *why* it moved: the weights shifted or the market performed. |
| **Budget allocation** | A recommended weekly split across markets, with a minimum and maximum share per market. Accept it, or edit it by hand with live validation. |
| **Campaign simulator** | Advance the campaign week by week. The simulation is seeded: a reset replays the same weeks exactly, so a demo always tells the same story. |
| **Foreign visitors target** | Editable target (10,000–500,000, default 150,000). It is stored in one place and drives the progress bar, the pace chart, the week summary and the AI briefs. |
| **Music intelligence** | Five metrics per market from a full year of weekly charts: artist dominance, local vs international, cross-country popularity, market diversity and *Beach, Please!* lineup affinity. |
| **Creator discovery** | YouTube, TikTok and Instagram creators per market in one list, filterable by platform and scored for audience, genre and festival fit. YouTube comes live from the YouTube API (or clearly labelled simulated creators without a key). TikTok and Instagram are AI estimates found by Gemini with Google Search. |
| **AI strategist and outreach** | A per-market campaign strategy and a localized outreach message for each creator, written by Gemini or Claude. |
| **Analytics** | Bump chart of ranks over time, pace towards the target, weekly spend and results, spend per market and spend vs tourist share. |

The landing page opens with a five-second cinematic intro. A liquid-glass sniper scope searches the dark screen,
locks on to the *Stream Snipe* title and "fires": an abstract flash of light and a shockwave. Then the light floods
out to the page. The title is a WebGL2 liquid-glass simulation that follows the cursor. You can skip the intro with
the button or with **Esc**. The intro does not play if your system asks for reduced motion, or if the tab opens in
the background.

---

## Quick start

You need **Node.js 22 or newer**.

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

The app works without any API keys. Without keys, creators are simulated and the AI features say they are not
configured. See [Configuration](#configuration) to turn them on.

**On macOS** you can double-click `Deschide Stream Snipe.command`. It installs the dependencies on the first run,
starts the app and opens the browser.

**After you pull new changes,** run `npx prisma generate` and `npm run setup` if `prisma/schema.prisma` changed.

**To start over,** run `npm run db:reset`. It deletes `prisma/dev.db` and seeds it again.

---

## Configuration

All keys go in `.env`. They are used only on the server and never reach the browser.

| Variable | Default | What it does |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | SQLite file, relative to `prisma/schema.prisma` |
| `YOUTUBE_API_KEY` | empty | YouTube Data API v3 key for live creator discovery. Empty means simulated creators |
| `YOUTUBE_CACHE_TTL_HOURS` | `24` | How long YouTube results stay cached before they are fetched again |
| `LLM_PROVIDER` | `gemini` | `gemini` or `anthropic`. Used by the strategist and outreach |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | empty / `gemini-flash-latest` | Gemini credentials and model. Also used for TikTok/Instagram discovery, whatever `LLM_PROVIDER` is |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` | empty / `claude-opus-5-5` | Claude credentials and model |

Without a key for the chosen provider, the strategist returns `503` and outreach falls back to an English template.

Check your keys with one real call to each AI feature:

```bash
npx tsx --env-file=.env scripts/llm-smoke.ts PL
```

> **Never commit `.env` or real keys.** `.env` is in `.gitignore`. Keep `.env.example` with empty values only.

---

## How the engine works

All the logic lives in `src/lib/domain/`. It is pure TypeScript with no database access, so every formula is unit
tested. Every parameter below is a campaign setting that you can change in **Settings**.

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

The weekly budget is the remaining budget spread evenly over the remaining days, so a change to the total budget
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
  `overall = 0.30·audience + 0.25·genre + 0.20·festival + 0.25·engagement`, × 0.8 for low-confidence channels
  (market only inferred from a regional search). Channels below 1,000 subscribers **and** 500 average recent views
  are not listed (`MIN_SUBSCRIBERS`, `MIN_AVG_VIEWS` in `src/lib/domain/creator-score.ts`). Hidden subscriber counts show as hidden.
- **TikTok and Instagram** (`AI_ESTIMATED`): Gemini searches the web with Google Search grounding and returns
  handle, approximate followers, niche and why the creator fits. A creator is kept only if its source URL is on a
  site Google actually returned and its handle looks real; the rest are removed and counted.
  `overall = (0.40·audience + 0.35·genre + 0.25·festival) × 0.9 / 0.75 / 0.5` for high / medium / low confidence,
  so an uncertain estimate cannot lead the list. Cached with the same TTL; **Refresh** updates both sources.
- Outreach drafts follow the platform: an email-style message for YouTube, a short direct message for TikTok and Instagram.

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

Artists, charts, simulated creators and weekly results are `SIMULATED`. **The artist names are invented, so no real
person gets made-up statistics.** The tourist share (35%) and the revenue per visitor (€150) are editable
assumptions, not facts. The full data dictionary is in [`data/DATA_DICTIONARY.md`](data/DATA_DICTIONARY.md).

**TikTok and Instagram creators are estimates from web search, not verified data.** There is no official TikTok or
Instagram API in the project, and nothing is scraped. Follower counts are rounded to two significant figures and
shown as approximate (`~120K`); the audience match always says *inferred*. Search grounding needs a Gemini key whose
Google AI Studio project allows it (free keys usually need billing enabled); without it the panel shows YouTube
creators and explains why TikTok and Instagram are missing.

---

## Project layout

```
data/                   countries.csv (brief CPAs), SIMULATED artists, charts and creators, DATA_DICTIONARY.md
docs/API.md             endpoint contracts
prisma/                 schema.prisma, seed.ts, dev.db (demo database)
python/                 optional scripts that build chart data from Spotify chart downloads
scripts/                demo data generator, LLM smoke test, test runner
src/app/                Next.js app router: page, layout, global styles
src/app/api/**          thin route handlers: Zod in, { ok, data } out
src/components/
  hero/                 landing hero and cinematic intro (replaceable; see hero/README.md)
  app/                  navbar, ticker, app shell
  overview/ ranking/ simulator/ analytics/ settings/ country/
                        dashboard sections and the per-market panel
  ui/                   liquid-glass type (WebGL2) and liquid-glass button
src/lib/domain/         pure engine: scoring, ranking, allocation, budget, calendar, outcomes, simulation,
                        market metrics, creator score, seeded RNG
src/lib/services/       database orchestration: campaign, countries, simulation, music, creators (YouTube),
                        LLM, strategist, outreach
src/lib/client/         browser store, API client, formatting
tests/                  Vitest: engine unit tests and database integration tests
```

**Stack:** Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS 4, Prisma 6 with SQLite, Zod 4, Vitest,
WebGL2. AI through the Gemini API or the Anthropic SDK.

---

## API

Every route returns `{ ok: true, data }` or `{ ok: false, error: { code, message, details } }`. The full contracts are in
[`docs/API.md`](docs/API.md).

Try a full campaign loop from the terminal:

```bash
curl localhost:3000/api/campaign                                    # weeks to 5 Sep 2027, weekly budget
curl -X PATCH localhost:3000/api/campaign -H "content-type: application/json" \
     -d '{"totalBudget": 2000000}'                                  # weekly budget follows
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
| The intro does not play | Your system has *reduce motion* turned on, or the tab opened in the background. This is on purpose. |
| No liquid effect on the title | WebGL2 is not available. The title falls back to outlined text. |

---

## Credits

- Liquid-glass type and liquid-glass button adapted from [21st.dev](https://21st.dev) components.
- Hero photo: green duotone of an [Unsplash photo](https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3)
  (Unsplash License).
- Built by the SMAR team for HACKSTAGE, for Nibiru and *Beach, Please!*.
