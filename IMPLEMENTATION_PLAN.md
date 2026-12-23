# Implementation status

As of 2026-12-23. Milestones M0 to M5 are built. **Editorial review has not started**, so this is a local preview and not a published site.

## Test results

Run on one Linux machine with Node 22 and Python 3.13.

| Check | Result |
| --- | --- |
| `uv run pytest` on SQLite | 118 passed |
| `uv run pytest tests/api` on PostgreSQL 16 | 87 passed |
| `pnpm test:web` | 17 passed |
| `pnpm test:e2e`, on a production build and a new database | 158 passed |
| `pnpm typecheck`, `ruff check`, `pnpm build` | Clean |
| Every public record page | 412 opened, 0 failed |
| Clean clone, then `scripts/start.sh` | Served pages in 18 seconds with a warm package cache |
| Restart with no network | Works |
| Seed run twice | No record changes, 0 warnings, 0 dangling references |
| Migrate and seed on a copy of a database | Only an audit entry added and cached lab runs cleared |
| Docker, PostgreSQL 17 | Three containers healthy. Base images needed this machine's certificate |
| GitHub Actions | Workflow updated, not yet run |

The browser suite covers each menu page with axe (WCAG 2.2 A and AA), 320-pixel layout, both journeys, saved links, Back and Reset, a failed map, a failed request,
two accounts and an anonymous browser, an expired session, closed admin pages, retraction after warm caches, a shared brief, print, reduced motion and the keyboard search.

## Data loaded

All downloads came from the publishers on 2026-12-23. See [DATA_SOURCES.md](DATA_SOURCES.md).

| Subject | Source | Latest period |
| --- | --- | --- |
| Governments | Census of Governments | 2022 |
| Public jobs and payroll | Census, public employment survey | March 2023 |
| State and local spending | Census, government finances | Fiscal 2022 |
| Population | Census estimates | 2025 |
| Government jobs under unemployment insurance | Bureau of Labor Statistics | 2025 |
| Public school students | National Center for Education Statistics | Fall 2024 |
| Election administration | Election Assistance Commission | 2024 |
| Federal buildings | General Services Administration | Fiscal 2025 |
| Federal awards by state | USAspending | Fiscal 2025 |
| Federal outlays and receipts | Treasury | Fiscal 2026 |
| Park visits | National Park Service | 2025 |

## Partly verified

- **Case studies.** The findings are sourced. Whether every recommendation was later closed is not confirmed for NARA, SSA, the National Park Service, Dallas or Baltimore. The pages say so.
- **AI-written assistant answers.** Built, but never run with a key. The keyless mode is tested.
- **Accessibility.** Automated checks only. No person has tested it with a screen reader.
- **State records laws.** One general entry, not fifty checked ones.

## Pending review by a person

- All 372 written records and all 12 dataset editions.
- **Controls and courses first.** They were written from general knowledge. Their cited pages were not opened.
- **Rules in motion.** Check these again before launch:
  - Outcomes of the NSM-22 and federal continuity policy reviews were not found.
  - The federal grant rules rewrite (2 CFR 200) and the procurement rules overhaul were not final.
  - Web accessibility dates under ADA Title II: April 26, 2027 and April 26, 2028.
  - Election and language-access policy.

## Not available

National FOIA totals, a count of Tribal governments, the condition of state and local buildings, counts of schools, districts and colleges, local completion times, and a
national total for federal awards by state. `/coverage` lists these for readers.

## Planned

- Test the contract against the three proposed partner projects.
- Shared rate-limit store, email verification, password reset and a second factor.
- School and district counts.

## Next steps

1. Review controls and courses against their cited pages, then approve them in **Administration**.
2. Confirm the five open case-study outcomes.
3. Run continuous integration on GitHub.
4. Test with a screen reader and with people who use these services.
5. Follow "Before going public" in [SECURITY.md](SECURITY.md).

## Baseline and design choices

- The target began at `beba01d` with a one-line README. The reference is `0e6da46`. See [REFERENCE_PARITY.md](REFERENCE_PARITY.md).
- Colors are in `apps/web/src/app/globals.css`: a deep green frame, one green accent, gold for the mark, purple only for fictional content. Chart colors passed the color-vision and contrast check in both themes.
- Icons are generic. No official seal is used.
