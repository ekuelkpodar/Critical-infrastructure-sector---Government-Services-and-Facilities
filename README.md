# Government Services and Facilities Intelligence Atlas

How public services reach people, how government facilities support them, and how communities maintain continuity.

An independent educational resource from Applied Insight, sector 11 of 16. It is not a government website and no agency has endorsed it.

![Opening page](docs/screenshots/01-overview.jpg)

More pictures: [screenshot tour](docs/SCREENSHOTS.md).

> **Local preview.** Every record is sourced and machine-checked. **No person has completed editorial review.** The app shows this in a banner, and hides
> unreviewed records when `ATLAS_ENVIRONMENT=production`.

## Start it

You need Python 3.11+, [uv](https://docs.astral.sh/uv/), Node 22 and pnpm 12. No API key or paid service is needed.

```bash
./scripts/start.sh            # installs, migrates, seeds, builds, then serves http://localhost:3000
```

Or run the parts yourself:

```bash
pnpm run setup                # dependencies, database, seed data
pnpm dev:api                  # http://localhost:8000/docs
pnpm dev:web                  # http://localhost:3000
```

With Docker: `docker compose up --build`.

The canonical entry is `/sectors/government-services-and-facilities`. The same pages are served from `/`.

The first account registered with the address in `ATLAS_BOOTSTRAP_ADMIN_EMAIL` becomes the administrator. Copy `.env.example` to `.env` to set it.

## Try these first

1. **Follow a public records request.** Shorten the finance search and delivery stays on day 7. Shorten the clerk's search and it moves to day 6.
2. **Follow a public dollar.** $800,000 promised and $520,000 paid are the same dollars at two stages, so they never add up to $1.32 million.
3. **Geographic atlas.** Switch the measure, select a state, open a source, download the CSV.
4. **Comparison.** Two figures are subtracted only when unit, place, period and coverage match.

## What is inside

| | Count |
| --- | ---: |
| Modules in the menu | 54 |
| Public record pages (all return 200) | 412 |
| Service profiles / facility archetypes | 30 / 24 |
| Controls / case studies / laws and guidance | 52 / 16 / 37 |
| Courses / lessons / quiz questions | 24 / 72 / 120 |
| Teaching labs | 7 |
| Graph nodes / relationships | 580 / 3,008 |
| Statistical values, from 11 official datasets | 14,811 |
| Research publications / registered sources | 153 / 158 |

## Check it

```bash
pnpm test:api                 # Pytest
pnpm test:web                 # Vitest
pnpm test:e2e                 # Playwright, on its own ports and a throwaway database
pnpm typecheck && uv run ruff check . && pnpm build
```

Latest results are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## Documents

| | |
| --- | --- |
| [ARCHITECTURE](ARCHITECTURE.md) | How the parts fit |
| [REFERENCE_PARITY](REFERENCE_PARITY.md) | What was adapted from the Chemical Atlas |
| [IMPLEMENTATION_PLAN](IMPLEMENTATION_PLAN.md) | Status, test evidence, gaps, next steps |
| [METHODOLOGY](METHODOLOGY.md) · [DATA_SOURCES](DATA_SOURCES.md) · [DATA_DICTIONARY](DATA_DICTIONARY.md) | Numbers and where they come from |
| [DISCLOSURE_POLICY](DISCLOSURE_POLICY.md) · [SECURITY](SECURITY.md) | What is never published, and how that is enforced |
| [docs/MIGRATIONS](docs/MIGRATIONS.md) | Database upgrades and rollback |
