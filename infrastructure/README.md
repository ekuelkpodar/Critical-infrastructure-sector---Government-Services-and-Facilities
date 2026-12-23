# Infrastructure

`docker/api.Dockerfile`, `docker/web.Dockerfile` and the root `docker-compose.yml` run PostgreSQL, the API and the web app on one machine.

Last built and started on 2026-12-23 with PostgreSQL 17: all three containers healthy, 14,811 values loaded, pages, records and a 404 checked. That machine's network
needed an extra certificate in the base images, so an unmodified `docker compose up --build` has not been run.

The web image stores the API address at build time. Pass `--build-arg ATLAS_API_URL=...` if yours is not `http://api:8000`.

This is not a production deployment. See "Before going public" in [SECURITY.md](../SECURITY.md).
