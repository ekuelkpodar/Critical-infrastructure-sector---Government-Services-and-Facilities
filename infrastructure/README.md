# Infrastructure

- `docker/api.Dockerfile`, `docker/web.Dockerfile` and the root `docker-compose.yml` define a local three-container stack (PostgreSQL, API, web).
- They have **not** been built or run in the authoring environment (no Docker daemon was available). The same code paths were verified without containers:
  migrations + seed + the full API test suite against PostgreSQL 14, and `next build` with the API unreachable.
- Nothing here deploys to a cloud provider. For a real deployment you additionally need TLS termination, `ATLAS_COOKIE_SECURE=true`, a strong `ATLAS_SESSION_SECRET`,
  managed PostgreSQL with backups, a shared rate-limit store if you run more than one API process (the built-in limiter is per-process), and log shipping.
