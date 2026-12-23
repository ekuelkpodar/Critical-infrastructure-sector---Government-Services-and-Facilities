# Migrations

The schema starts at revision `0001`. The Chemical Atlas migrations were not copied, so there is no upgrade path from a Chemical database. Do not point this
project at one.

```bash
uv run atlas migrate          # apply
uv run atlas seed             # load content and snapshots; safe to repeat
```

**Before upgrading a database you care about:** copy it, run both commands on the copy, compare row counts, then upgrade the original. For SQLite, stop the API
and copy `data/atlas.db`. For PostgreSQL, use `pg_dump`.

**Seeding twice** changes no records. Each run adds one audit entry and clears cached lab runs. It does not touch accounts, assessments or review decisions.

**Undo** a data edition with `atlas rollback`, and a content record with `atlas retract`. Neither deletes history.

**A new migration:** change `sector_core/models.py`, run `uv run alembic revision --autogenerate -m "..."`, read the result, then run the API tests on SQLite
and PostgreSQL (`ATLAS_TEST_DATABASE_URL` must name an empty database).
