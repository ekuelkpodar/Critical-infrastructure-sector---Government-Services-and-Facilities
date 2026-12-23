# Architecture

```
apps/web        Next.js: pages, no data of its own. Reads the API on every request.
apps/api        FastAPI: public, private and administration routes; the `atlas` command line
packages/       sector-core (models, disclosure, publication, contract) · ui · types · visualizations
services/       ingestion · analytics · knowledge-graph · simulation · research (libraries, not separate servers)
data/seeds/government-services-and-facilities/
                content/*.yaml (written content) · snapshots/ (official data, one folder per dataset)
database/       Alembic migrations
tests/          api · data · e2e
```

## One request, end to end

`YAML or snapshot → validation → database → public filter → API → page → source drawer → export`

Each arrow is a function with tests. The web app holds no figures. A test fails if it names a measure or category the API does not have.

## Data model

- **Written content** (topics, services, archetypes, controls, cases, laws, glossary, courses) has one table per kind with shared columns for state, classification, sources and checksum.
- **Statistics** share one fact table: measure × category × place × period × dataset edition. A missing value has a reason and no number.
- **Editions** are immutable. A refresh adds one. A rollback points back to an earlier one.
- **Graph** nodes and edges are relational rows. Each edge has evidence, scope, dates, confidence with a reason, and `observed`, `interpreted` or `fictional`.
- **Private rows** (assessments, answers, progress, sessions) belong to one account and share no query with public output.
- **Synthetic journeys and labs** are code in `services/simulation` and `sector_core/journeys.py`. `data/synthetic` is reserved for generated files and is empty.

## Publication

State: `draft → validated → reviewed → approved → published → archived`. Classification is separate: public educational, public statistical, synthetic, private
organizational, restricted, rejected.

A record is public only if **both** allow it. `sector_core/disclosure.py` holds the filter used by lists, search, graph, contract, exports and the assistant.
In a preview, `validated` records are also shown, behind a banner. Production shows only `published` ones.

Nothing is cached between a retraction and the reader: pages render on request, API answers are `no-cache`, and in-process indexes are rebuilt when content changes.
A browser test warms six surfaces, retracts a record and checks that each one has dropped it.

## Web

- `lib/api.ts` reads on the server and `lib/client.ts` in the browser. The browser only calls the site's own origin.
- `lib/urlstate.ts` keeps filters in the address. Private answers and typed text never go there.
- `components/content.tsx` renders every record type from one layout.
- Map shapes are bundled. No tiles or fonts are fetched from outside. If the map cannot start, the table stays.

## Sectors

Sector identity is a value in `sector_core/sectors.py`, never a setting changed per request. `government-facilities`, `government-facilities-sector` and
`government-services-facilities` are aliases of one record.

`GET /api/v1/contract` is a versioned, read-only export for other projects. Use by the Critical Infrastructure Intelligence, Regulatory Intelligence Knowledge
Graph and Network Dynamics Engine projects is **proposed**. It has been round-trip tested here, not against those applications.

## Differences from the reference

- The API serves the sector's own content types. Chemical tables, routes and migrations were not carried over.
- URL changes happen in the browser, without a server round trip.
- There is no page-level loading file: with one, Next.js answers 200 for a missing record.
- The rate limiter counts in memory, per process. Use a shared store if you run more than one API process.
