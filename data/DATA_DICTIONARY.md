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

One row per artist per country chart. Artist names are invented.

| Column | Type | Description |
|---|---|---|
| country_code | ISO alpha-2 | Chart country |
| artist_name | text | Artist |
| genre | text, lowercase | e.g. `rap`, `trap`, `drill`, `hip-hop`, `afro-trap`, `pop`, `pop-folk`, `electronic` |
| current_rank | int ≥ 1 | Rank in the latest chart week (1 = top) |
| previous_rank | int ≥ 1, optional | Rank one week earlier |
| popularity | 0–100 | Popularity indicator (relative within the source) |
| growth_rate | decimal | Popularity change over the history window, e.g. `0.25` = +25% |
| data_source | text | Where the row came from |
| data_status | status | `SIMULATED` for the demo file |

## artist_weekly_rankings.csv: SIMULATED

Long format: one row per artist per chart week. Optional. Without it, momentum uses `previous_rank → current_rank`.

| Column | Type | Description |
|---|---|---|
| country_code | ISO alpha-2 | Chart country |
| artist_name | text | Must match `artists.csv` |
| week_start | YYYY-MM-DD | Chart week (Monday) |
| rank | int ≥ 1 | Rank that week |
| data_status | status | Provenance |

Derived on import (`CALCULATED`):

- **Momentum** (0–100, 50 = flat). Let `d_w = (rank w weeks ago − rank now) / chart size`. Then `momentum = 50 + 100·(0.5·d1 + 0.3·d4 + 0.2·d8)`. ≥ 65 means RISING; ≤ 35 means DECLINING.
- **Festival fit** (0–100) = `100·(0.5·genreFit + 0.3·growth + 0.2·audience)`. `genreFit` comes from a genre table, where hip-hop/rap/trap/drill = 1. `growth` is half momentum and half popularity growth. `audience` = popularity / 100. Popularity alone does not make a good booking.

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

## Replacing demo data with real data

1. Export real charts in the same columns, with `data_status` set to `USER_PROVIDED` (or `VERIFIED_API` if pulled from an API).
2. Overwrite `artists.csv` and `artist_weekly_rankings.csv`, or `POST /api/artists/import` with the CSV text.
3. Re-import. Invalid rows are rejected and reported by line number; valid rows still load.
