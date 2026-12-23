# Reference parity

What was adapted from the Chemical Intelligence Atlas, and what was not.

| | |
| --- | --- |
| Reference | `ekuelkpodar/critical-infrastructure-sector---chemical` at `0e6da46af1c7aa02f3da303b85891f81779b7b4b` |
| Target baseline | `beba01d56a716dc4b239e01add078b0587e25580` (a one-line README) |
| Reuse | Same owner. The reference has no license file or third-party notices to carry over |
| Reference changed? | No. It stays in a separate checkout |

**Executed**, in an exported copy: 68 Python tests passed, 12 web tests passed, database migrated and seeded with no warnings, web build succeeded.
**Read only:** its pages, documents, continuous integration and browser tests. Its browser tests were not run here.

**Copied and adapted:** the shell, interface components, chart and map wrappers, account and session code, review queue and import framework.
**Written new:** content model, all content, all twelve import adapters, both journeys, all seven labs, comparison rules, briefs and coverage page.
**Left out:** Git history, databases, screenshots, chemical content, molecular viewer, chemical migrations and seeds.

## Evidence key

- **R**: `routes.spec.ts` opens the page, checks for errors and runs axe. `mobile.spec.ts` checks it at 320 pixels.
- **F**: a named workflow in `flows.spec.ts`.
- **A**: a test in `tests/api` or `tests/data`.

"Done" means built and passing those tests. It does not mean a person has reviewed the content.

## Routes

| Reference route | What a reader does there | Target route | What changed | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| `/` | Understand the sector | `/` | Opens with one question and one request in six parts | Done | R |
| `/overview` | See headline figures | `/overview` | Six measures that are never added together | Done | R, A |
| `/ecosystem` | See how parts connect | `/ecosystem` | Government, service, building and channel | Done | R |
| `/industries`, `/segments` | Browse the sector's parts | `/service-catalog`, `/archetypes` | 30 services and 24 kinds of place, none of them real sites | Done | R, A |
| `/chemicals` | Read a profile with a 3D molecule | `/service-catalog/[slug]`, `/archetypes/[slug]` | A six-layer model with a text outline replaces the molecule | Done | R |
| `/raw-materials` | See what production needs | `/workforce`, `/finance`, `/procurement` | People, money and purchases | Done | R |
| `/supply-chain` | Follow a product | `/follow-a-request` | A fictional request with parallel searches | Done | R, F, A |
| `/economy` | See economic measures | `/finance`, `/spending`, `/follow-a-dollar` | A ledger that separates promised from paid | Done | R, F, A |
| `/trade` | See imports and exports | `/grants`, `/spending` | Trade does not apply. Federal awards by state instead | Done | R |
| `/atlas` | Explore the map | `/atlas` | Eleven datasets, states and territories, table fallback | Done | R, F, A |
| `/statistics`, `/data` | Browse and download figures | `/datasets`, `/comparison`, `/coverage` | A stated reason when figures cannot be compared, and a list of gaps | Done | R, F, A |
| `/graph` | Explore relationships | `/knowledge-graph` | New types and three guided paths | Done | R, F, A |
| `/cross-sector` | See links to other sectors | `/dependencies` | All 15 other sectors, each with uncertainty | Done | R, A |
| `/organizations` | Learn who does what | `/institutions`, `/roles`, `/jurisdictions` | General roles, no agency rankings | Done | R |
| `/facilities` | Learn about sites | `/archetypes`, `/ownership`, `/operations` | No site data of any kind | Done | R, A |
| `/process-safety` | Learn safe operation | `/maintenance`, `/physical-safety`, `/accessibility` | Building upkeep and safe access | Done | R |
| `/physical-security` | Learn protection | `/physical-safety` | Life safety, no security layouts | Done | R |
| `/cyber`, `/cyber-defense` | Find defensive controls | `/controls`, `/identity`, `/cloud` | 52 controls with owner, checklist and measure | Done | R, A |
| `/emergency`, `/resilience` | Plan for disruption | `/continuity`, `/scenario-comparison` | Fictional plans side by side | Done | R |
| `/incidents` | Learn from cases | `/cases` | 16 cases that separate confirmed, proposed and unknown | Done, some follow-up unverified | R, A |
| `/regulations` | Find rules | `/regulations` | 37 entries with who each binds | Done | R, A |
| `/environment` | See environmental effects | `/energy` | Building energy and water in general terms. No emissions data | Partial | R |
| `/technology`, `/emerging-tech` | Learn the technology | `/digital-services`, `/building-technology`, `/responsible-ai` | Includes a review exercise for AI use | Done | R |
| `/fertilizer` | Read a spotlight | `/education`, `/elections`, `/heritage` | Three focus areas | Done | R |
| `/simulation` | Run models | `/simulation-lab` | Seven new models, baseline beside change | Done | R, F, A |
| `/academy` | Take a course | `/academy` | 24 courses in six tracks, synced progress | Done | R, F, A |
| `/research` | Find publications | `/research` | Filters for topic, type, year, institution and open access | Done | R, A |
| `/assistant` | Ask a question | `/assistant` | Uses tested calculators, and declines private requests | Done without a key. AI-written mode untested | R, F, A |
| `/assessment` | Score practices privately | `/assessment` | 13 areas, separate unknown and not applicable | Done | R, F, A |
| `/browse`, `/search` | Search everything | `/search`, Ctrl K | Same disclosure filter as the pages | Done | R, F, A |
| `/collections`, `/reports` | Save and share | `/collections`, `/reports`, `/reports/brief` | Links hold fixed ids only | Done | R, F, A |
| `/account` | Sign in | `/account` | Unchanged in purpose | Done | R, F, A |
| `/admin` | Review and publish | `/admin/*` | Five views, with retraction and rollback | Done | R, F, A |

## Added

`/glossary`, `/sources`, `/methodology`, `/change-log`, and topic pages for privacy, records, data governance and performance.

## Gaps against the reference

- No environmental statistics.
- No static showcase page. `docs/` holds a [screenshot tour](docs/SCREENSHOTS.md) instead.
