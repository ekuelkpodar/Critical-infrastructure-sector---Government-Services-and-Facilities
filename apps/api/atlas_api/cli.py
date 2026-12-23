"""`atlas` command line: migrations, seeding, ingestion, review and user administration."""
from __future__ import annotations

import json
from pathlib import Path

import typer
from sqlalchemy import select

from sector_core import models as m
from sector_core.db import session_scope
from sector_core.publication import ROLES
from sector_core.settings import REPO_ROOT, get_settings

from .publishing import decide_review

app = typer.Typer(no_args_is_help=True, add_completion=False, help="Government Services and Facilities Intelligence Atlas administration")


@app.command()
def migrate(revision: str = "head") -> None:
    """Apply database migrations."""
    from alembic import command
    from alembic.config import Config

    url = get_settings().database_url
    if url.startswith("sqlite:///"):
        Path(url[len("sqlite:///"):]).parent.mkdir(parents=True, exist_ok=True)
    cfg = Config(str(REPO_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(REPO_ROOT / "database" / "migrations"))
    command.upgrade(cfg, revision)
    typer.echo(f"Database at revision {revision}")


@app.command()
def seed(quiet: bool = False) -> None:
    """Load reference content and committed data snapshots (idempotent)."""
    from .seed import run_seed

    with session_scope() as s:
        report = run_seed(s)
    if not quiet:
        typer.echo(json.dumps({k: v for k, v in report.items() if k != "warnings"}, indent=2, default=str))
    for w in report["warnings"]:
        typer.echo(f"warning: {w}", err=True)
    typer.echo(f"Seed complete with {len(report['warnings'])} warning(s).")


@app.command()
def ingest(adapter: str = typer.Argument(..., help="An adapter name, or 'list'"),
           dry_run: bool = typer.Option(False, help="Fetch, validate and compare. Change nothing."),
           seeds: bool = typer.Option(False, help="Write the snapshot under data/seeds for committing, not data/staging")) -> None:
    """Refresh one official dataset. The new edition is staged, never shown, until an administrator approves it."""
    from atlas_ingestion import openalex
    from atlas_ingestion.core import compare, load_snapshot, quarantine, validate_records
    from atlas_ingestion.official import ADAPTERS

    adapters = ADAPTERS | {"openalex": ("openalex-government-services", openalex.fetch)}
    if adapter not in adapters:
        typer.echo("\n".join(f"{k}\t{v[0]}" for k, v in adapters.items()))
        raise typer.Exit(0 if adapter == "list" else 2)
    dataset, fetch = adapters[adapter]
    try:
        snap = fetch()
    except Exception as exc:
        # The edition already shown is left alone; the failure is recorded for an operator.
        if not dry_run:
            with session_scope() as s:
                quarantine(s, adapter, dataset, exc)
        typer.echo(f"{type(exc).__name__}: {exc}", err=True)
        raise typer.Exit(1)
    if dry_run:
        with session_scope() as s:
            _, report = validate_records(s, snap.records)
            typer.echo(json.dumps({"validation": report, "difference": compare(s, snap)}, indent=2))
        return
    path = snap.write(staging=not seeds)
    typer.echo(f"Snapshot written: {path.relative_to(REPO_ROOT)}")
    if seeds:
        typer.echo("Run `atlas seed` to load it.")
        return
    with session_scope() as s:
        v = load_snapshot(s, snap, status="draft", snapshot_path=path)
        typer.echo("This edition is already loaded." if v is None else f"Edition {v.id} is staged and waiting for review. It is not public. Difference: {json.dumps(v.quality_report['diff'])}")


@app.command()
def rollback(dataset: str, reason: str = typer.Option(..., help="Why the current edition is being withdrawn")) -> None:
    """Withdraw the current edition of a dataset and return to the previous one."""
    from .publishing import rollback as run

    with session_scope() as s:
        typer.echo(f"Now showing: {run(s, dataset, reason, None, 'administrator')}")


@app.command()
def retract(table: str, slug: str, reason: str = typer.Option(...)) -> None:
    """Withdraw a content record from every public surface."""
    from .publishing import decide_content

    with session_scope() as s:
        typer.echo(decide_content(s, table, slug, "retract", reason, None, "administrator"))


review_app = typer.Typer(help="Review queue for ingested dataset versions")
app.add_typer(review_app, name="review")


@review_app.command("list")
def review_list() -> None:
    with session_scope() as s:
        for item in s.scalars(select(m.ReviewItem).order_by(m.ReviewItem.id)):
            typer.echo(f"{item.id}\t{item.state}\t{item.item_type}:{item.item_ref}\t{item.title}")


@review_app.command("approve")
def review_approve(item_id: int, notes: str = "") -> None:
    with session_scope() as s:
        decide_review(s, item_id, True, None, "administrator", notes or "approved from CLI")
    typer.echo("Approved and published.")


@review_app.command("reject")
def review_reject(item_id: int, notes: str = "") -> None:
    with session_scope() as s:
        decide_review(s, item_id, False, None, "administrator", notes or "rejected from CLI")
    typer.echo("Rejected; the version will never be public.")


@app.command("set-role")
def set_role(email: str, role: str) -> None:
    """Assign a role to an existing account."""
    if role not in ROLES or role == "public":
        raise typer.BadParameter(f"role must be one of {', '.join(r for r in ROLES if r != 'public')}")
    with session_scope() as s:
        user = s.scalar(select(m.UserProfile).where(m.UserProfile.email == email.lower()))
        if user is None:
            raise typer.BadParameter("no such user")
        user.role = role
        s.add(m.AuditLog(action="user.set_role", target=f"user:{user.id}", detail={"role": role, "via": "cli"}))
    typer.echo(f"{email} is now {role}")


@app.command()
def serve(host: str = "127.0.0.1", port: int = 8000, reload: bool = False) -> None:
    """Run the API server."""
    import uvicorn

    # The app writes its own structured request log (path only); uvicorn's access log would also record query strings.
    uvicorn.run("atlas_api.main:app", host=host, port=port, reload=reload, access_log=False)


if __name__ == "__main__":
    app()
