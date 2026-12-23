# Disclosure policy

A fact can be public and still not belong here. The Atlas explains how services work. It does not help anyone find, rank or target a place or person.

## Never collected or published

- Building pins, addresses, coordinates, floor plans, equipment positions, occupancy or staff rosters.
- Voter lookup, voter records, polling-place directories, live results, election-system layouts or partisan advice.
- Agency security comparisons, exposure rankings, real system inventories or real operational dependencies.
- Government applications, identity documents or free-text personal details.
- Imports of a real agency network.

## Published

- National, state and territory totals from official publications.
- General profiles of services, places, roles and controls.
- Fictional examples, labeled on screen, in files and in the API.
- Published audits and laws, with what is confirmed kept apart from what is proposed or unknown.

## How it is enforced

| Rule | Where | Test |
| --- | --- | --- |
| Nothing below state or territory | `disclosure.py`, at import and at query | `test_geography_stops_at_state_and_territory` |
| Forbidden fields stripped from output | `scrub()` | `test_public_endpoints_work_and_expose_nothing_forbidden` |
| No named sites or people in the graph | graph builder | `test_graph_has_provenance_and_no_sites_or_people` |
| Withheld values stay withheld | parsers | `test_qcew_suppressed_cells_are_missing_not_zero_and_counties_are_dropped` |
| Private answers never reach public output | separate tables and routes | `test_private_assessments_are_isolated_from_other_users_and_all_public_output` |
| Retraction applies everywhere at once | index reset | `test_retraction_clears_warm_caches`, and a browser test |
| Unreviewed records hidden in production | `visible_statuses()` | `test_production_hides_unreviewed_records` |

## Adding data

1. Is there a published total at state level or above? If only site-level data exists, find a summary or mark the figure unavailable.
2. Could combining it with something here single out a place or person? If so, leave it out.
3. Record source, terms, coverage and limits. A new edition waits for a person's approval.

If you find something that should not be here, retract it first (`atlas retract`) and discuss it after.
