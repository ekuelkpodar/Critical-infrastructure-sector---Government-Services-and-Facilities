## What is not available, and why

| Missing figure | What was found | What to do |
| --- | --- | --- |
| National FOIA request totals | No stable machine-readable aggregate was confirmed | Add an adapter for the annual report data once its layout is confirmed |
| Count of Tribal governments | The Census of Governments excludes them | Use the Federal Register list of recognized Tribes, as its own measure |
| Condition of state and local buildings | No national statistic found | Leave unavailable |
| Counts of schools, districts and colleges | Enrollment is loaded; institution counts are not | Extend the `enrollment` adapter to the NCES directory tables |
| Local service completion times | Published locally, with different definitions | Leave unavailable |
| Whether audit recommendations were later closed | Not verified for every case study | Open each audit body's tracker during editorial review |
| National total of federal awards by state | The state table has no national row, and the Atlas does not add one | Read state rows only |

## Refresh a dataset

```bash
uv run atlas ingest list            # adapter names
uv run atlas ingest employment      # download, check, and hold for review
```

A refresh is held until an administrator approves it in **Administration > Review queue**. The current edition stays public. A changed file layout is
quarantined. To withdraw an edition, run `uv run atlas rollback <dataset> --reason "..."`. No adapter needs a key. `ATLAS_OPENALEX_API_KEY` only raises a limit.
