# Stream Snipe API

Base URL: `http://localhost:3000/api`. JSON in, JSON out.

```jsonc
// success
{ "ok": true, "data": { ... } }
// failure (4xx/5xx)
{ "ok": false, "error": { "code": "BUDGET_EXCEEDED", "message": "human readable", "details": { ... } | null } }
```

Common error codes:

| Code | Status | Meaning |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Zod validation failed; `details` = `[{ path, message }]` |
| `INVALID_JSON` | 400 | Body is not JSON |
| `NOT_FOUND` | 404 | Unknown country, creator, or week |
| `CONFLICT` | 409 | Duplicate, or the simulation changed concurrently |
| `NO_ALLOCATION` | 409 | Advance called with no confirmed allocation |
| `CAMPAIGN_COMPLETE` | 409 | All weeks simulated |
| `SIMULATION_STARTED` | 409 | Start date frozen; reset first |
| `LLM_NOT_CONFIGURED` | 503 | No key for the chosen `LLM_PROVIDER` |

Provenance: every dataset carries `status` ∈ `VERIFIED_API | USER_PROVIDED | CALCULATED | AI_ESTIMATED | SIMULATED`.
Dates are `YYYY-MM-DD`. Money is EUR. Percent-like fields named `pct`/`*Pct`/`*Share` are fractions (0.25 = 25%). The exception is `/config/weights`, which takes percent.

---

## Countries

### `GET /countries[?includeInactive=true]`
Array of countries: `{ id, code, name, language, cpa, cpaStatus, potential, accessibility, lineupFit, scoreStatus, minAllocationPct, maxAllocationPct, active, createdAt, updatedAt }`.

### `POST /countries`
Adds a market.
```json
{ "code": "PT", "name": "Portugal", "language": "pt", "cpa": 28, "potential": 60, "accessibility": 55, "lineupFit": 65 }
```
Optional: `minAllocationPct`, `maxAllocationPct` (0..1). Statuses are set to `USER_PROVIDED`.

### `GET /countries/:code`
One country.

### `PATCH /countries/:code`
Any subset of `{ name, language, cpa, potential, accessibility, lineupFit, minAllocationPct, maxAllocationPct, active }`. Scores are 0–100. Editing scores sets `scoreStatus = USER_PROVIDED`. CPA is never changed by the simulation, only here.

### `GET /countries/:code/intelligence`
One-call country view:
```ts
{
  country, strategic: { score, weights, contributions, status },
  ranking,                       // same row shape as GET /rankings
  performance: { status, rows }, // weekly SIMULATED results
  nextAllocation: { week, recommended, confirmed },
  artists: { top, rising, bookingCandidates },
  creators,                      // see Creators
  latestStrategy,                // or null
  sources
}
```

---

## Configuration and campaign

### `GET /config/weights` · `PUT /config/weights`
Strategic factor weights in **percent**, which must sum to 100 (±0.5). They are stored normalized.
```json
{ "potential": 40, "accessibility": 30, "lineupFit": 30 }
```

### `GET /campaign`
```ts
{
  campaign: { id, name, startDate, startDateIsDefault, endDate, totalBudget,
              strategicWeightStart, strategicWeightEnd, perfWeights, factorWeightsPct,
              assumptions: { touristShare, revenuePerVisitor, extraRevenuePerTourist, status, note },
              minAllocationPct, maxAllocationPct, allocationAlphaStart, allocationAlphaEnd, allocationCpaBeta,
              weeklyNoise, countryBias, seed, ... },
  calendar: { startDate, endDate, totalDays, totalWeeks, finalWeekDays, finalWeekPartial, currentWeek,
              weeks: [{ week, startDate, endDate, days }] },
  budget: { totalBudget, weeklyBudget, spent, remaining, remainingWeeks, remainingDays,
            nextWeek: { week, startDate, endDate, days, budget } | null, status },
  run: { id, seed, currentWeek, status },
  target: { tourists, deadline: "2027-09-05" }   // tourists = campaign.touristTarget (editable)
}
```
`startDateIsDefault: true` means the start date is today's date, read at runtime.

### `PATCH /campaign`
Any subset of the editable fields. Returns the same shape as `GET /campaign`.
- Send **either** `totalBudget` **or** `weeklyBudget`. The other is derived: `total = weekly × totalDays / 7`, so a partial final week is prorated.
- `startDate: null` means "today at runtime". The start date cannot change once week 1 has run (`SIMULATION_STARTED`).
- `endDate` defaults to `2027-09-05`. Changing the duration alone keeps `totalBudget` and recalculates the weekly budget.
- `totalBudget` cannot drop below the money already spent.
- `seed` applies to the next reset.
- `touristTarget`: integer foreign visitors target, 10000 to 500000 (default 150000). Drives `target.tourists` and every `targetProgress`.

### `GET /campaign/duration?startDate=&endDate=&totalBudget=|weeklyBudget=`
Pure preview, nothing stored. Returns `calendar` fields plus `budget: { totalBudget, weeklyBudget } | null`.

---

## Rankings, performance, simulation

### `GET /rankings`
Live ranking computed from current weights and scores, plus the latest results. Movement is relative to the last stored snapshot.
```ts
{
  week, totalWeeks, strategicWeight, performanceWeight, status, note,
  rows: [{
    country: { code, name, cpa, cpaStatus, scoreStatus },
    countryId, rank, previousRank, rankMovement,     // + = climbed
    score, previousScore, strategicScore, performanceScore, strategicWeight,
    weightOnlyRank,                                  // rank if only weights had changed
    movementCause: "INITIAL" | "NONE" | "PERFORMANCE" | "WEIGHTS" | "MIXED",
    components: {
      strategic:   { score, normalized, weight, contribution },
      performance: { score, weight, contribution, realizedCpa,
                     normalized: { acquisitions, tourists, revenue, efficiency }, metricWeights },
      movement:    { total, fromWeights, fromPerformance }
    },
    strategicBreakdown: { score, weights, contributions: { potential, accessibility, lineupFit } }
  }]
}
```
Formula:
- `score = w · strategicNormalized + (1 − w) · performance`
- Both terms are min-max scaled to 0–100 across countries.
- `w` moves linearly from `strategicWeightStart` (0.8) to `strategicWeightEnd` (0.2) as `week / totalWeeks` goes from 0 to 1.
- `performance` = weighted mean of the min-max normalized cumulative acquisitions, tourists, revenue and efficiency (acquisitions per euro).

### `GET /rankings?week=N`
Stored snapshot for week N (0 = initial). Rows are ordered by rank.

### `GET /rankings/history`
Recharts-ready. `{ ranks: [{ week, DE: 1, FR: 2, ... }], scores: [{ week, DE: 71.2, ... }] }`.

### `GET /performance[?week=N][&country=XX]`
```ts
{ runId, currentWeek, status: "SIMULATED", target,
  weekly: [{ week, spend, acquisitions, tourists, revenue, cumTourists, cumRevenue, targetProgress }],
  rows:   [{ country, week, spend, cpa, estimatedAcquisitions, responseFactor, acquisitions, tourists, revenue,
             cumSpend, cumAcquisitions, cumTourists, cumRevenue, status }] }
```

### `GET /simulation`
`{ runId, seed, currentWeek, totalWeeks, status }`

### `POST /simulation/advance`
Simulates the next week. Previous weeks are never overwritten.
1. Uses the confirmed allocation for that week. If there is none, it carries last week's shares forward and adds a warning. If there is no allocation at all, it fails with `NO_ALLOCATION`.
2. `estimatedAcquisitions = spend / fixedCPA`. A seeded `responseFactor` is applied: a persistent country bias × weekly noise. Both are configurable; `0` gives the exact formula.
3. Tourists and revenue come from the campaign assumptions.
4. The ranking is recomputed and a snapshot is stored.
```ts
{ week, totalWeeks, period, weekBudget, strategicWeight, campaignComplete, warnings, status: "SIMULATED",
  totals: { spend, acquisitions, tourists, revenue, cumTourists, targetProgress },
  performance: [...rows], ranking: [...rows] }
```
Same seed + same configuration ⇒ identical results.

### `POST /simulation/reset`
Body `{}` or `{ "seed": 123 }`. Archives the current run (its history is kept) and starts at week 0.

---

## Budget allocation

### `POST /allocations/recommend`
Computes and stores (as `RECOMMENDED`) next week's allocation. **Nothing is applied.**
- Raw weight: `weight = (score/100)^α × (medianCPA / CPA)^β`.
- `α` moves from `allocationAlphaStart` to `allocationAlphaEnd` with progress.
- Per-country min/max shares are enforced with water-filling.
```ts
{ week, weekBudget, weekDays, alpha, referenceCpa, applied: false, comparedWith, status, note,
  totals: { amount, acquisitions, tourists, revenue },
  rows: [{ country, countryId, code, amount, pct, rawWeight, expectedAcquisitions, expectedTourists,
           expectedRevenue, explanation, previousAmount, previousPct, deltaAmount }] }
```

### `POST /allocations/confirm`
Either accept the recommendation:
```json
{ "source": "RECOMMENDED" }
```
or set amounts manually (countries left out get €0):
```json
{ "allocations": [{ "countryCode": "HU", "amount": 2500 }, { "countryCode": "DE", "amount": 1800 }] }
```
- Fails with `BUDGET_EXCEEDED` when the total exceeds the week's budget.
- Min/max share breaches in manual input come back as `warnings`.
- Returns `{ weekBudget, allocated, unallocated, warnings, week, recommended, confirmed }`.

### `GET /allocations[?week=N]`
`{ week, recommended: [...], confirmed: [...] }`. Defaults to the next week.

---

## Music intelligence

### `GET /artists?country=&view=&limit=`
`view` ∈ `all | top | rising | declining | hiphop | booking`.
```ts
{ view, count, note,
  artists: [{ id, country, name, origin, isLocal, genre, currentRank, previousRank, rankChange, popularity, growthRate,
              momentumScore, trend: "RISING"|"STABLE"|"DECLINING", festivalFitScore, isHipHop,
              status, scoresStatus: "CALCULATED", history: [{ weekStart, rank }] }] }
```
- **Momentum**: 50 means flat. ≥65 is RISING; ≤35 is DECLINING.
- **Festival fit**: 50% genre, 30% growth, 20% audience. See `data/DATA_DICTIONARY.md`.

### `POST /artists/import`
An empty body `{}` re-reads `data/artists.csv` and `data/artist_weekly_rankings.csv`. Or send CSV text:
```json
{ "artistsCsv": "country_code,artist_name,...\n...", "historyCsv": "..." }
```
- Only the countries present in the import are replaced.
- Invalid rows are skipped and reported in `errors` (by line number).
- Returns `{ imported, countries, historyRows, errors }`.

### `GET /music/markets[?country=XX]`
The five market metrics and the annual top 20 per market, over all stored chart weeks. The line-up comes from `data/festival_lineup.csv`; the demo line-up is SIMULATED. Formulas are in `data/DATA_DICTIONARY.md`.
```ts
{ status: "CALCULATED", dataStatuses: { charts: [...], lineup: [...] }, note, lineupErrors,
  countries: [{
    country, basis: "STREAMS" | "RANK_POINTS", weeks, chartedArtists,
    metrics: {
      artistDominance:        { score, top5Share, hhi },
      localVsInternational:   { score, localShare, internationalShare, unknownOriginShare },
      crossCountryPopularity: { score, crossCountryShare, artists },
      marketDiversity:        { score, artistEntropy, genreEntropy, genres },
      beachPleaseAffinity:    { score, lineupShare, lineupOverlap, genreFit, lineupArtists }
    },
    annualTop: [{ rank, artist, origin, isLocal, genre, annualStreams, share, weeksPresent, crossCountry, onLineup }]
  }],
  crossCountryArtists: [{ artist, origin, markets, totalStreams, onLineup }] }
```
Every score is 0–100. Shares are fractions. Returns 404 `NOT_FOUND` for a market without chart data.

---

## Creators (YouTube, TikTok, Instagram)

### `GET /creators?country=&status=VERIFIED_API|SIMULATED|AI_ESTIMATED&platform=youtube|tiktok|instagram&limit=`
```ts
[{ id, platform, externalId, country, name, handle, url, language, description, status, retrievedAt,
   verified:   { status, channelCountry, subscriberCount, viewCount, videoCount, recentVideos },   // from the API
   calculated: { status: "CALCULATED", avgRecentViews, engagementRate, audienceScore, genreScore,
                 festivalScore, engagementScore, overallScore, explanation },
   estimated:  null | { status: "AI_ESTIMATED", followers, niche, fitReason, confidence, sourceUrl },  // TikTok/Instagram only
   countryEvidence: "API_COUNTRY" | "LANGUAGE_INFERRED" | "SEARCH_REGION_INFERRED" | "AI_INFERRED",
   countryInferred: boolean }]
```
Formulas (YouTube):
- Engagement: `engagement = 0.6·min(100, ER/6%) + 0.4·min(100, avgViews/subscribers/25%)`, where `ER = (likes + comments) / views` over recent videos.
- Overall: `overall = 0.30·audience + 0.25·genre + 0.20·festival + 0.25·engagement`, × 0.8 when the channel is low confidence (`SEARCH_REGION_INFERRED`).
- YouTube gives no reliable audience geography, so the country link is labeled inferred unless the channel sets its own country.
- Reach threshold: real channels with fewer than 1,000 subscribers **and** fewer than 500 average recent views are never listed (`MIN_SUBSCRIBERS`, `MIN_AVG_VIEWS` in `src/lib/domain/creator-score.ts`). A hidden subscriber count is `null` and judged on views alone.

Formula (TikTok/Instagram, nothing measured):
- `overall = (0.40·audience + 0.35·genre + 0.25·festival) × confidence factor` (high 0.9, medium 0.75, low 0.5). Audience is 70 when the sources place the creator in the market, else 40, always inferred. Genre and festival come from the niche only, never from the model's own fit reason.

### `POST /creators/discover`
```json
{ "country": "PL", "query": "polski rap", "force": false }
```
Returns `{ mode, stale, error, fetchedAt, expiresAt, creators }`. `mode` is one of:

| Mode | When |
|---|---|
| `LIVE` | Fetched now. Costs about 120 YouTube quota units |
| `CACHED` | Served from cache within `YOUTUBE_CACHE_TTL_HOURS` (24 h by default) |
| `STALE_CACHE` | The API failed; older live data is served and `error` explains why |
| `SIMULATED_FALLBACK` | No key, or failure with no cache: the SIMULATED set, flagged |

### `POST /creators/social`
TikTok and Instagram creators found by Gemini with Google Search grounding. Needs `GEMINI_API_KEY` (whatever `LLM_PROVIDER` is), on a project that allows search grounding. On free keys grounding usually needs billing enabled.
```json
{ "country": "HU", "force": false }
```
Returns `{ mode, error, fetchedAt, expiresAt, removed, creators }`. Every creator is `AI_ESTIMATED`. `removed` lists the results dropped for having no real web source. A provider problem never fails the request: it comes back as a `mode` with an `error` message.

| Mode | When |
|---|---|
| `LIVE` | Searched now |
| `CACHED` | Served from cache within `YOUTUBE_CACHE_TTL_HOURS` |
| `STALE_CACHE` | Gemini failed; older estimates are served and `error` explains why |
| `NOT_CONFIGURED` | No `GEMINI_API_KEY` |
| `UNAVAILABLE` | Gemini failed (quota, timeout, output without JSON) and there is no cache |

A creator is kept only if all of these hold:
- the handle is a valid TikTok/Instagram handle and does not look like a placeholder
- `sourceUrl` is an http(s) URL on a site that Google Search actually returned for this request (grounding metadata)
- a source on tiktok.com or instagram.com is the page of that same handle

Followers are rounded to 2 significant figures (123,456 → 120,000) so they never look measured.

### `POST /creators/:id/outreach`
Body: `{ "variant": "short" | "detailed" | "casual" }`. Returns an editable draft. **Nothing is ever sent.**
```ts
{ id, creatorId, creatorName, variant, language, subject, message, englishSummary,
  generator: "LLM" | "TEMPLATE", model, status, editable: true, sent: false, note, createdAt }
```
- Without an AI key for `LLM_PROVIDER` you get an English template.
- With a key, the model writes the message in the creator's language.
- TikTok and Instagram drafts are written as direct messages (TikTok at most 60 words, Instagram at most 90) and never cite a specific post, since none is known.
- Copy-to-clipboard: the frontend copies `subject + "\n\n" + message`.

### `GET /creators/:id/outreach`
Previous drafts for a creator.

---

## AI campaign strategist

### `POST /strategy`
Body: `{ "country": "PL", "explanationLanguage": "en" | "ro" }`. Needs `ANTHROPIC_API_KEY`, otherwise returns 503 `LLM_NOT_CONFIGURED`.
```ts
{ id, createdAt, country,
  calculated: { status: "CALCULATED", ranking, budget: { weekBudget, suggestedWeeklyBudget, suggestedShare, ... },
                scenarios: [{ name, weeklyBudget, acquisitions, tourists, revenue, overRemainingWeeks }] },
  ai: { status: "AI_ESTIMATED", model, opportunityOverview, campaignAngle,
        slogans: [{ text, language, explanation }], socialCopy: [{ platform, text, language, explanation }],
        contentConcepts: [{ platform: "tiktok"|"instagram", title, concept }],
        recommendedCreators: [{ creatorId, why }], outreachMessages: [{ creatorId, language, message }],
        localArtists: [{ name, why }], emergingArtists: [{ name, why }],
        budgetCommentary, risks: [], nextActions: [], dataCaveats: [] },
  removedUnsupportedReferences: [],   // creator IDs or artist names the model referenced that are not in the data
  dataStatuses }
```
- All numbers (budget, scenarios, expected outcomes) are calculated by the engine. The model only writes the narrative.
- Provider: `LLM_PROVIDER` = `gemini` (model `GEMINI_MODEL`, default `gemini-flash-latest`) or `anthropic` (model `ANTHROPIC_MODEL`, default `claude-opus-5-5`, with server-side refusal fallback).
- Gemini 503s (overloaded) are retried twice before an error is returned.

### `GET /strategy?country=PL`
The last 5 strategies for that country.

---

## Provenance

### `GET /sources`
`{ sources: [{ key, name, status, description, url, retrievedAt }], integrations: { youtube: { configured }, llm: { provider, configured, model } } }`
