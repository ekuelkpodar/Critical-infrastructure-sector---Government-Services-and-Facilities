FROM python:3.11-slim
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
COPY pyproject.toml uv.lock alembic.ini ./
COPY apps/api apps/api
COPY packages/sector-core packages/sector-core
COPY services services
RUN uv sync --frozen --no-dev
COPY database database
COPY data/seeds data/seeds
COPY data/synthetic data/synthetic
RUN useradd --system --uid 10001 atlas && mkdir -p data/raw && chown -R atlas /app/data
USER atlas
EXPOSE 8000
CMD ["atlas", "serve", "--host", "0.0.0.0", "--port", "8000"]
