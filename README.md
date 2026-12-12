# Stream Snipe: Road to 150K (backend)

Marketing intelligence backend for Nibiru and Beach, Please!: market ranking, budget allocation, a week-by-week campaign simulation, music and creator intelligence, and Claude-written campaign strategies.

## Run it (VS Code terminal)

Needs Node.js 22+.

```powershell
npm install
copy .env.example .env
npm run setup      # creates prisma/dev.db and seeds demo data
npm run dev        # http://localhost:3000/api/campaign
npm test           # 55 tests, uses a throwaway prisma/test.db
```

To start over from scratch, run `npm run db:reset`. This deletes `prisma/dev.db` and re-seeds it.

Keys go in `.env` and stay server-side:

- `YOUTUBE_API_KEY`: live creator discovery. Without it you get the SIMULATED creators, flagged as such.
- `LLM_PROVIDER`: `gemini` (default) or `anthropic`. Powers the strategist and localized outreach.
- `GEMINI_API_KEY` / `GEMINI_MODEL` (default `gemini-flash-latest`), or `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` (default `claude-opus-5-5`). Without a key for the chosen provider, the strategist returns 503 and outreach uses an English template.

Check the live keys with `npx tsx --env-file=.env scripts/llm-smoke.ts PL`. It makes one outreach draft and one strategy.

## Layout

```
data/                 countries.csv (brief CPAs), SIMULATED artists/charts/creators, DATA_DICTIONARY.md
prisma/               schema.prisma, seed.ts
scripts/              generate-demo-data.ts (deterministic SIMULATED dataset generator)
src/lib/domain/       pure logic, no DB: scoring, calendar, budget, outcomes, ranking, allocation, simulation,
                      artists, creator-score, rng
src/lib/services/     DB orchestration: countries, campaign, simulation, music, creators (YouTube), llm,
                      outreach, strategist, intelligence
src/app/api/**        thin route handlers (Zod in, { ok, data } out)
docs/API.md           endpoint contracts for the frontend
tests/                Vitest: engine units + DB integration
```

## Demo flow

1. `GET /api/campaign`: shows weeks to 5 Sep 2027 and the weekly budget.
2. `PATCH /api/campaign {"totalBudget": 2000000}`: the weekly budget follows.
3. `POST /api/allocations/recommend`, then `POST /api/allocations/confirm {"source":"RECOMMENDED"}`.
4. `POST /api/simulation/advance`. Repeat steps 3–4 and watch `GET /api/rankings`.
5. `POST /api/simulation/reset`: the same seed replays identically.

## Data honesty

- CPA values come from the brief (`USER_PROVIDED`). The simulation never changes them.
- Initial strategic scores are `AI_ESTIMATED`. Edit them; edited scores become `USER_PROVIDED`.
- Artists, charts, creators and weekly results are `SIMULATED`. Names are invented, so no real person gets fabricated statistics.
- Tourist share (35%) and revenue per visitor (€150) are editable assumptions, not facts.
