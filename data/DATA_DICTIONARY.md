# Data dictionary

All files are UTF-8 CSV with a header row. `data_status` / `*_status` columns use the provenance values:

| Status | Meaning |
|---|---|
| `VERIFIED_API` | Retrieved from an official API (e.g. YouTube Data API v3), with a retrieval timestamp |
| `USER_PROVIDED` | Entered or supplied by the Stream Snipe team |
| `CALCULATED` | Derived by a documented formula from other data |
| `AI_ESTIMATED` | Estimated by an AI model or an analyst's judgement; not measured |
| `SIMULATED` | Demonstration data. Not real. Never present as fact |

## countries.csv

One row per market. Add a row to add a market; `country_code` is the permanent identity.

| Column | Type | Description |
|---|---|---|
| country_code | ISO 3166-1 alpha-2 | Stable identity, e.g. `DE` |
| country_name | text | Display name |
| language | ISO 639-1 | Primary language for localized copy and outreach |
| cpa_eur | number > 0 | Fixed reference cost per acquisition (EUR). The simulation never changes it |
| cpa_status | status | Provenance of the CPA (`USER_PROVIDED` from the brief) |
| potential | 0–100 | Market size and audience appetite |
| accessibility | 0–100 | Ease and cost of travelling to the festival |
| lineup_fit | 0–100 | Fit between local taste and the festival line-up |
| score_status | status | Initial values are `AI_ESTIMATED`; they switch to `USER_PROVIDED` once edited in the app |

## artists.csv: SIMULATED

One row per artist per country chart. Artist names are invented. The demo has 12 local artists per market, plus the two biggest artists of some neighbouring markets and 9 international artists (US, CA, PR, NG, SE, RO) that chart in several markets.

| Column | Type | Description |
|---|---|---|
| country_code | ISO alpha-2 | Chart country |
| artist_name | text | Artist. The same name in several markets = the same artist |
| origin_country | ISO alpha-2, optional | Artist's home country. Local = equal to `country_code`. Empty = unknown |
| genre | text, lowercase | e.g. `rap`, `trap`, `drill`, `hip-hop`, `afro-trap`, `pop`, `pop-folk`, `electronic` |
| current_rank | int ≥ 1 | Rank in the latest chart week (1 = top) |
| previous_rank | int ≥ 1, optional | Rank one week earlier |
| popularity | 0–100 | Popularity indicator (relative within the source) |
| growth_rate | decimal | Popularity change over the history window, e.g. `0.25` = +25% |
| data_source | text | Where the row came from |
| data_status | status | `SIMULATED` for the demo file |

## artist_weekly_rankings.csv: SIMULATED

Long format: one row per artist per chart week. Optional. Without it, momentum uses `previous_rank → current_rank`. The demo covers 52 weeks, 2025-12-15 to 2026-12-07.

| Column | Type | Description |
|---|---|---|
| country_code | ISO alpha-2 | Chart country |
| artist_name | text | Must match `artists.csv` |
| week_start | YYYY-MM-DD | Chart week (Monday) |
| rank | int ≥ 1 | Rank that week |
| streams | number ≥ 0, optional | Streams that week in that market. Without it, market metrics use rank points |
| data_status | status | Provenance |

Derived on import (`CALCULATED`):

- **Momentum** (0–100, 50 = flat). Let `d_w = (rank w weeks ago − rank now) / chart size`. Then `momentum = 50 + 100·(0.5·d1 + 0.3·d4 + 0.2·d8)`. ≥ 65 means RISING; ≤ 35 means DECLINING.
- **Festival fit** (0–100) = `100·(0.5·genreFit + 0.3·growth + 0.2·audience)`. `genreFit` comes from a genre table, where hip-hop/rap/trap/drill = 1. `growth` is half momentum and half popularity growth. `audience` = popularity / 100. Popularity alone does not make a good booking.

## festival_lineup.csv: SIMULATED placeholder

The Beach, Please! bill used for the affinity metric. The demo file is invented: replace it with the real line-up (`data_status` = `USER_PROVIDED`). It is read on every request, so no re-import is needed.

| Column | Type | Description |
|---|---|---|
| artist_name | text | Must match chart names to count as overlap (case-insensitive) |
| origin_country | ISO alpha-2, optional | Artist's home country |
| genre | text, optional | Genre |
| billing | text, optional | e.g. `HEADLINER`, `MAIN`, `SUPPORT` |
| data_status | status | Provenance |

## Market metrics (`GET /api/music/markets`, `CALCULATED`)

Per market, over all chart weeks. An artist's weight is its total streams in that market. A market without stream counts uses rank points instead: `chart size + 1 − rank`, summed over weeks (`basis = RANK_POINTS`). Scores are 0–100.

1. **Artist Dominance** = top 5 artists' share of the market's streams × 100. Also returns the HHI (sum of squared shares). Higher = a few artists dominate.
2. **Local vs International** = share of streams from artists whose `origin_country` is the market × 100. Also returns the international share and the unknown-origin share.
3. **Cross-Country Popularity** = share of streams from artists charting in ≥ 2 markets × 100. A separate list gives every cross-country artist with its markets and total streams.
4. **Market Diversity** = 100 × (0.5 × artist entropy + 0.5 × genre entropy). Each entropy is Shannon entropy of stream shares divided by ln(n): 0 = one artist or genre takes everything, 1 = equal split.
5. **Beach, Please! Affinity** = 100 × (0.5 × lineup overlap + 0.5 × genre fit). Lineup overlap = streams share of artists on the line-up ÷ 25%, capped at 1. Genre fit = stream-weighted festival genre fit (table above).

The same call returns each market's annual top 20 artists, with streams, share, weeks present, origin and line-up flag.

## creators_simulated.csv: SIMULATED

Fallback creator set, used when no `YOUTUBE_API_KEY` is configured or no live data was ever fetched. Channel names are invented.

| Column | Type | Description |
|---|---|---|
| country_code | ISO alpha-2 | Target market |
| channel_id | text | `SIM-<CC>-<n>`. Never a real YouTube ID |
| channel_name, handle, language, description | text | Channel profile |
| subscriber_count, view_count, video_count | int | Channel totals |
| avg_recent_views, avg_recent_likes, avg_recent_comments | number | Averages over recent videos |
| recent_video_titles | text, ` \| `-separated | Recent video titles |
| country_evidence | `API_COUNTRY` \| `LANGUAGE_INFERRED` \| `SEARCH_REGION_INFERRED` | How the market link is known |
| data_status | status | `SIMULATED` |

## TikTok / Instagram creators: AI_ESTIMATED (not a file)

Found per market by Gemini with Google Search grounding (`POST /api/creators/social`) and stored in the `Creator` table
with `platform` = `tiktok` or `instagram` and `status` = `AI_ESTIMATED`. Never `VERIFIED_API`: no official TikTok or
Instagram API is used, and nothing is scraped.

| Field | Type | Description |
|---|---|---|
| platform | `tiktok` \| `instagram` | Platform of the account |
| externalId | text | `<platform>:<handle>` |
| handle | text | `@handle`, checked against the platform's handle rules and placeholder patterns |
| followerEstimate | int or null | Approximate followers stated by the source, rounded to 2 significant figures. Null when the source gives none |
| niche | text | What the creator posts, per the source |
| fitReason | text | Model-written reason for the fit with the festival and market. Not used in the score |
| sourceUrl | URL | Web page the estimate came from. It must be on a site Google Search returned for that request, or the creator is removed |
| confidence | `low` \| `medium` \| `high` | Model's confidence in the source; multiplies the score by 0.5 / 0.75 / 0.9 |
| countryEvidence | `AI_INFERRED` | The market link is always inferred |

Limitations: web search can be out of date, follower counts are rough, and an account can change or disappear. Check
every profile before contacting it.

## Replacing demo data with real data

1. Export real charts in the same columns, with `data_status` set to `USER_PROVIDED` (or `VERIFIED_API` if pulled from an API).
2. Overwrite `artists.csv` and `artist_weekly_rankings.csv`, or `POST /api/artists/import` with the CSV text. Overwrite `festival_lineup.csv` with the real line-up.
3. Re-import. Invalid rows are rejected and reported by line number; valid rows still load.
